import { auth } from '@/auth';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import prisma from '../../../../../prisma/client';
import { POST as createService } from '../../route';
import { POST } from '../media/comments/route';
import { GET, PATCH } from './route';

vi.mock('@/auth', () => ({ auth: vi.fn() }));

const USERS = [
  { id: 'ana', name: 'Ana', roles: ['MEDIA'] },
  { id: 'bia', name: 'Bia', roles: ['MEDIA'] },
  { id: 'adm', name: 'Adm', roles: ['ADMIN'] },
  { id: 'leo', name: 'Leo', roles: ['WORSHIP'] },
] as const;

function as(id: (typeof USERS)[number]['id']) {
  const u = USERS.find((x) => x.id === id)!;
  vi.mocked(auth).mockResolvedValue({
    user: { id: u.id, email: `${u.id}@test.com`, roles: [...u.roles] },
    expires: new Date(Date.now() + 60_000).toISOString(),
  } as never);
}

const ctx = (slug: string, id = 0) => ({ params: Promise.resolve({ slugOrId: slug, id: String(id) }) });
const json = (body: unknown, method = 'POST') => new Request('http://localhost/x', { method, body: JSON.stringify(body) });

async function newService(slug: string) {
  as('adm');
  const res = await createService(
    new Request('http://localhost/api/services', {
      method: 'POST',
      body: JSON.stringify({
        title: slug,
        slug,
        date: '2026-12-06T10:00:00Z',
        isDeleted: false,
        worshipLeader: null,
        leaders: [],
        plan: {
          startTime: '10:00',
          sections: [
            {
              id: 's1',
              type: 'CULTO',
              label: 'Culto',
              order: 1,
              units: [{ clientId: 'u1', type: 'OUTRO', order: 1, semitoneTranspose: 0, arrangementId: null, durationMin: null, label: 'Abertura', metadata: null }],
            },
          ],
        },
      }),
    })
  );
  expect(res.status).toBe(200);
}

beforeEach(async () => {
  await prisma.conversationRead.deleteMany();
  await prisma.conversationState.deleteMany();
  await prisma.mediaComment.deleteMany();
  await prisma.user.deleteMany();
  for (const u of USERS) await prisma.user.create({ data: { id: u.id, email: `${u.id}@test.com`, name: u.name, roles: [...u.roles] } });
  await newService('culto');
  // Camada da Mídia com as tarefas t1 e t2 (t3 não existe: conversa de tarefa removida).
  const service = await prisma.service.findUniqueOrThrow({ where: { slug: 'culto' }, select: { id: true } });
  const task = (id: string) => ({ id, text: id, colors: [], file: '', done: false });
  await prisma.serviceMedia.upsert({
    where: { serviceId: service.id },
    create: { serviceId: service.id, data: { entries: { u1: [{ id: 'e1', functionId: 1, text: 't1 · t2', file: '', colors: [], done: false, tasks: [task('t1'), task('t2')] }] }, crew: [] } },
    update: {},
  });
});

const comment = (taskId: string, body = 'oi') => POST(json({ taskId, body }) as never, ctx('culto'));
const summary = async () => (await GET(new Request('http://localhost/x'), ctx('culto'))).json();
const patch = (body: unknown) => PATCH(json(body, 'PATCH') as never, ctx('culto'));

describe('central de conversas', () => {
  it('só Mídia e Admin', async () => {
    as('leo');
    expect((await GET(new Request('http://localhost/x'), ctx('culto'))).status).toBe(403);
    expect((await patch({ action: 'read', refs: ['t1'] })).status).toBe(403);
  });

  it('resposta de outra pessoa é novidade para quem participa; ler zera', async () => {
    as('ana');
    await comment('t1', 'Microfone 3 falhando');
    as('bia');
    await comment('t1', 'Troco a pilha');

    as('ana');
    let s = await summary();
    expect(s.forYouUnread).toBe(1);
    expect(s.conversations[0]).toMatchObject({ ref: 't1', count: 2, participating: true, unread: 1, last: { authorName: 'Bia', body: 'Troco a pilha' } });

    expect((await patch({ action: 'read', refs: ['t1'] })).status).toBe(204);
    s = await summary();
    expect(s.forYouUnread).toBe(0);
    expect(s.conversations[0].unread).toBe(0);

    // Adm não participa: a conversa é novidade só "dos outros"
    as('adm');
    s = await summary();
    expect(s).toMatchObject({ forYouUnread: 0, othersUnread: 1 });
  });

  it('resolver grava quem resolveu; comentário novo reabre', async () => {
    as('ana');
    await comment('t2', 'Slide sem data');
    as('bia');
    expect((await patch({ action: 'resolve', ref: 't2' })).status).toBe(204);
    expect((await summary()).conversations[0].resolved).toMatchObject({ byName: 'Bia' });

    as('ana');
    await comment('t2', 'Ainda falta a hora');
    expect((await summary()).conversations[0].resolved).toBeNull();

    as('bia');
    await patch({ action: 'resolve', ref: 't2' });
    await patch({ action: 'reopen', ref: 't2' });
    expect((await summary()).conversations[0].resolved).toBeNull();
  });

  it('conversa de tarefa que não existe mais na camada não aparece', async () => {
    as('ana');
    await comment('t3', 'tarefa removida');
    await comment('t1', 'existe');
    expect((await summary()).conversations.map((c: { ref: string }) => c.ref)).toEqual(['t1']);
  });

  it('dados inválidos', async () => {
    as('ana');
    expect((await patch({ action: 'read', refs: [] })).status).toBe(400);
  });
});

describe('conversas por tipo', () => {
  it('sem tipo vale a Mídia (aba aberta antes dos tipos); com o tipo explícito, a mesma conversa', async () => {
    as('ana');
    expect((await comment('t1', 'sem tipo')).status).toBe(201);
    expect((await POST(json({ kind: 'media-task', taskId: 't1', body: 'com tipo' }) as never, ctx('culto'))).status).toBe(201);
    const s = await summary();
    expect(s.conversations).toHaveLength(1);
    expect(s.conversations[0]).toMatchObject({ kind: 'media-task', ref: 't1', count: 2 });
    expect((await patch({ action: 'resolve', kind: 'media-task', ref: 't1' })).status).toBe(204);
    expect((await summary()).conversations[0].resolved).toMatchObject({ byName: 'Ana' });
  });

  it('tipo desconhecido é recusado; comentário de outro tipo no banco não aparece na Mídia nem na central', async () => {
    as('ana');
    expect((await POST(json({ kind: 'outro', taskId: 't1', body: 'x' }) as never, ctx('culto'))).status).toBe(400);
    expect((await GET(new Request('http://localhost/x'), ctx('culto'))).status).toBe(200);
    expect((await patch({ action: 'read', kind: 'outro', refs: ['t1'] })).status).toBe(400);

    const service = await prisma.service.findUniqueOrThrow({ where: { slug: 'culto' }, select: { id: true } });
    await prisma.mediaComment.create({ data: { serviceId: service.id, kind: 'outro', taskId: 't1', authorName: 'Bia', authorId: 'bia', body: 'de outro lugar' } });
    await comment('t1', 'da Mídia');
    const s = await summary();
    expect(s.conversations).toHaveLength(1);
    expect(s.conversations[0]).toMatchObject({ kind: 'media-task', count: 1, unread: 0 });

    const { GET: listComments } = await import('../media/comments/route');
    const list = await (await listComments(new Request('http://localhost/x'), ctx('culto'))).json();
    expect(list.map((c: { body: string }) => c.body)).toEqual(['da Mídia']);
  });
});
