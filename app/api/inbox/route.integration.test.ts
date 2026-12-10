import { auth } from '@/auth';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import prisma from '../../../prisma/client';
import { GET } from './route';

vi.mock('@/auth', () => ({ auth: vi.fn() }));

const USERS = [
  { id: 'ana', roles: ['MEDIA'] },
  { id: 'bia', roles: ['MEDIA'] },
  { id: 'leo', roles: ['WORSHIP'] },
  { id: 'adm', roles: ['ADMIN'] },
  { id: 'gui', roles: [] },
] as const;

function as(id: (typeof USERS)[number]['id']) {
  const u = USERS.find((x) => x.id === id)!;
  vi.mocked(auth).mockResolvedValue({
    user: { id: u.id, email: `${u.id}@test.com`, roles: [...u.roles] },
    expires: new Date(Date.now() + 60_000).toISOString(),
  } as never);
}

const inbox = async () => (await GET()).json();
const task = (id: string) => ({ id, text: `Tarefa ${id}`, colors: [], file: '', done: false });

/** Liturgia da igreja com a tarefa t1 na Mídia e uma música (blocos b1, b2) no plano. */
async function service(slug: string, { date = new Date(), status = 'PUBLISHED' as 'PUBLISHED' | 'DRAFT', createdById = 'adm' } = {}) {
  const song = await prisma.song.create({ data: { title: `Música ${slug}`, slug: `musica-${slug}`, lyrics: '' } });
  const arrangement = await prisma.songArrangement.create({
    data: {
      songId: song.id,
      key: 'G',
      isServiceArrangement: true,
      units: { create: [{ type: 'VERSE', content: '[G]Primeira linha', order: 1, uid: 'b1' }, { type: 'VERSE', content: 'Dois', order: 2, uid: 'b2' }] },
    },
  });
  const s = await prisma.service.create({
    data: {
      slug,
      title: `Culto ${slug}`,
      date,
      scope: 'CHURCH',
      status,
      createdById,
      plan: { startTime: null, sections: [{ id: 's1', type: 'CULTO', label: 'Culto', order: 1, units: [{ clientId: 'u1', type: 'SONG', order: 1, arrangementId: arrangement.id }] }] },
    },
  });
  const fn = await prisma.mediaFunction.upsert({ where: { name: 'Projeção' }, create: { name: 'Projeção', color: '#112233' }, update: {} });
  await prisma.serviceMedia.create({
    data: { serviceId: s.id, data: { entries: { u1: [{ id: 'e1', functionId: fn.id, text: 'Tarefa t1', file: '', colors: [], done: false, tasks: [task('t1')] }] }, crew: [] } },
  });
  return { id: s.id, block: (uid: string) => `${arrangement.id}:${uid}` };
}

const comment = (serviceId: number, authorId: string, kind: string, taskId: string, body: string, createdAt = new Date()) =>
  prisma.mediaComment.create({ data: { serviceId, authorId, authorName: authorId, kind, taskId, body, createdAt } });

beforeEach(async () => {
  await prisma.conversationRead.deleteMany();
  await prisma.conversationState.deleteMany();
  await prisma.mediaComment.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.serviceMedia.deleteMany();
  await prisma.service.deleteMany();
  await prisma.user.deleteMany();
  for (const u of USERS) await prisma.user.create({ data: { id: u.id, email: `${u.id}@test.com`, name: u.id.toUpperCase(), roles: [...u.roles] } });
});

describe('GET /api/inbox — central única de notificações', () => {
  it('só as conversas de que a pessoa participa, de várias liturgias; com resposta nova primeiro', async () => {
    const a = await service('a');
    const b = await service('b');
    const t0 = Date.now();
    await comment(a.id, 'ana', 'media-task', 't1', 'minha', new Date(t0 - 5000));
    await comment(a.id, 'bia', 'media-task', 't1', 'resposta da Bia', new Date(t0 - 4000));
    await comment(b.id, 'ana', 'song-block', b.block('b1'), 'no bloco', new Date(t0 - 1000));
    await comment(b.id, 'bia', 'song-block', b.block('b2'), 'conversa só da Bia', new Date(t0));

    as('ana');
    const r = await inbox();
    expect(r.conversations).toHaveLength(2);
    expect(r.conversations[0]).toMatchObject({
      kind: 'media-task',
      ref: 't1',
      unread: 1,
      service: { slug: 'a', title: 'Culto a' },
      last: { body: 'resposta da Bia' },
      target: { kind: 'media-task', taskText: 'Tarefa t1', functionName: 'Projeção' },
    });
    expect(r.conversations[1]).toMatchObject({
      kind: 'song-block',
      unread: 0,
      target: { kind: 'song-block', blockType: 'VERSE', blockNumber: 1, songTitle: 'Música b', firstLine: 'Primeira linha' },
    });
    expect(r.unreadCount).toBe(1);
    expect(r.admin).toBeNull();
  });

  it('o Louvor não recebe conversas das tarefas da Mídia, mesmo tendo comentado antes de perder o perfil', async () => {
    const a = await service('a');
    await comment(a.id, 'leo', 'media-task', 't1', 'antigo');
    await comment(a.id, 'leo', 'song-block', a.block('b1'), 'bloco');
    as('leo');
    const r = await inbox();
    expect(r.conversations.map((c: { kind: string }) => c.kind)).toEqual(['song-block']);
  });

  it('liturgia antiga, apagada, rascunho de outra pessoa e tarefa removida ficam de fora', async () => {
    const old = await service('antiga', { date: new Date(Date.now() - 90 * 86_400_000) });
    const gone = await service('apagada');
    await prisma.service.update({ where: { id: gone.id }, data: { isDeleted: true } });
    const draft = await service('rascunho', { status: 'DRAFT', createdById: 'adm' });
    const ok = await service('ok');
    for (const s of [old, gone, draft, ok]) await comment(s.id, 'ana', 'media-task', 't1', 'x');
    await comment(ok.id, 'ana', 'media-task', 'removida', 'tarefa que saiu');
    as('ana');
    const r = await inbox();
    expect(r.conversations.map((c: { service: { slug: string }; ref: string }) => `${c.service.slug}:${c.ref}`)).toEqual(['ok:t1']);
  });

  it('o Admin recebe as notificações dele na mesma resposta e no número; sem perfil, lista vazia', async () => {
    await prisma.notification.create({ data: { userId: 'adm', type: 'NEW_USER_REGISTERED', entityId: 'gui', payload: { name: 'Gui' } } });
    as('adm');
    const r = await inbox();
    expect(r.admin.unreadCount).toBe(1);
    expect(r.unreadCount).toBe(1);
    as('gui');
    expect(await inbox()).toEqual({ conversations: [], admin: null, unreadCount: 0 });
  });
});
