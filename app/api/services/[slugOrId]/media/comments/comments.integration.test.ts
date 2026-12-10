import { auth } from '@/auth';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import prisma from '../../../../../../prisma/client';
import { POST as createService } from '../../../route';
import { DELETE, PATCH } from './[id]/route';
import { GET, POST } from './route';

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
});

describe('comentários das tarefas da Mídia', () => {
  it('só Mídia e Admin; o autor vem do login, não do corpo', async () => {
    as('leo');
    expect((await GET(new Request('http://localhost/x'), ctx('culto'))).status).toBe(403);
    expect((await POST(json({ taskId: 't1', body: 'oi' }) as never, ctx('culto'))).status).toBe(403);

    as('ana');
    const res = await POST(json({ taskId: 't1', body: '  Microfone 3 falhando  ', authorId: 'bia', authorName: 'Bia' }) as never, ctx('culto'));
    expect(res.status).toBe(201);
    const created = await res.json();
    expect(created).toMatchObject({ taskId: 't1', body: 'Microfone 3 falhando', author: { id: 'ana', name: 'Ana' }, mine: true, canDelete: true });

    expect((await POST(json({ taskId: 't1', body: '   ' }) as never, ctx('culto'))).status).toBe(400);
  });

  it('só quem escreveu edita; quem escreveu ou o Admin apaga', async () => {
    as('ana');
    const { id } = await (await POST(json({ taskId: 't1', body: 'da Ana' }) as never, ctx('culto'))).json();

    as('bia');
    const list = await (await GET(new Request('http://localhost/x'), ctx('culto'))).json();
    expect(list[0]).toMatchObject({ id, mine: false, canDelete: false });
    expect((await PATCH(json({ body: 'mexi' }, 'PATCH') as never, ctx('culto', id))).status).toBe(403);
    expect((await DELETE(new Request('http://localhost/x'), ctx('culto', id))).status).toBe(403);

    as('ana');
    const edited = await (await PATCH(json({ body: 'da Ana (corrigido)' }, 'PATCH') as never, ctx('culto', id))).json();
    expect(edited).toMatchObject({ body: 'da Ana (corrigido)' });
    expect(edited.editedAt).not.toBeNull();

    as('adm');
    const forAdmin = await (await GET(new Request('http://localhost/x'), ctx('culto'))).json();
    expect(forAdmin[0]).toMatchObject({ mine: false, canDelete: true });
    expect((await DELETE(new Request('http://localhost/x'), ctx('culto', id))).status).toBe(204);
    expect(await prisma.mediaComment.count()).toBe(0);
  });

  it('comentário de outra liturgia não é alcançável por esta', async () => {
    await newService('outro');
    as('ana');
    const { id } = await (await POST(json({ taskId: 't1', body: 'no outro' }) as never, ctx('outro'))).json();
    expect((await DELETE(new Request('http://localhost/x'), ctx('culto', id))).status).toBe(404);
    expect(await (await GET(new Request('http://localhost/x'), ctx('culto'))).json()).toEqual([]);
  });
});
