import { auth } from '@/auth';
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import prisma from '../../../prisma/client';
import { GET as GET_PEOPLE } from '../people/route';
import { GET, POST } from './route';
import { GET as GET_ONE, PATCH as PATCH_ONE, POST as POST_ONE } from './[slugOrId]/route';

vi.mock('@/auth', () => ({ auth: vi.fn() }));

const session = (id: string) => ({
  user: { id, email: `${id}@test.com`, roles: ['ADMIN'] },
  expires: new Date(Date.now() + 60_000).toISOString(),
});

const plan = {
  startTime: '10:00',
  sections: [{ id: 's1', type: 'CULTO', label: 'Culto', order: 1, units: [] }],
};

function body(extra: Record<string, unknown>) {
  return JSON.stringify({
    title: 'Culto',
    slug: 'culto-leaders',
    date: '2026-12-06T10:00:00Z',
    isDeleted: false,
    worshipLeader: null,
    plan,
    ...extra,
  });
}

let ana: { id: string };
let hugo: { id: string };

beforeEach(async () => {
  await prisma.user.deleteMany();
  ana = await prisma.user.create({ data: { id: 'ana', email: 'ana@test.com', name: 'Ana Souza', roles: ['ADMIN'] } });
  hugo = await prisma.user.create({ data: { id: 'hugo', email: 'hugo@test.com', name: 'Hugo Lima' } });
  vi.mocked(auth).mockResolvedValue(session('ana') as never);
});

describe('vários dirigentes', () => {
  it('guarda a lista, deriva o texto e devolve na leitura', async () => {
    const res = await POST(
      new Request('http://localhost/api/services', {
        method: 'POST',
        body: body({
          worshipLeader: 'ignorado',
          leaders: [
            { userId: ana.id, name: 'Ana Souza' },
            { userId: hugo.id, name: 'Hugo Lima' },
            { userId: null, name: 'Visitante' },
          ],
        }),
      })
    );
    expect(res.status).toBe(200);
    const created = await res.json();
    expect(created.worshipLeader).toBe('Ana Souza, Hugo Lima e Visitante');
    expect(created.leaders).toEqual([
      { userId: 'ana', name: 'Ana Souza' },
      { userId: 'hugo', name: 'Hugo Lima' },
      { userId: null, name: 'Visitante' },
    ]);

    expect(created.leaderPeople).toEqual([
      { userId: 'ana', name: 'Ana Souza', image: null },
      { userId: 'hugo', name: 'Hugo Lima', image: null },
      { userId: null, name: 'Visitante', image: null },
    ]);

    const list = await (await GET(new Request('http://localhost/api/services?view=list'))).json();
    expect(list[0].leaders).toEqual(['Ana Souza', 'Hugo Lima', 'Visitante']);
    expect(list[0].leaderPeople).toEqual([
      { userId: 'ana', name: 'Ana Souza', image: null },
      { userId: 'hugo', name: 'Hugo Lima', image: null },
      { userId: null, name: 'Visitante', image: null },
    ]);
  });

  it('trocar a lista ao salvar substitui os dirigentes e conta de usuário apagado vira só o nome', async () => {
    const created = await (
      await POST(
        new Request('http://localhost/api/services', {
          method: 'POST',
          body: body({ leaders: [{ userId: ana.id, name: 'Ana Souza' }, { userId: hugo.id, name: 'Hugo Lima' }] }),
        })
      )
    ).json();

    const saved = await POST_ONE(
      new NextRequest(`http://localhost/api/services/${created.slug}`, {
        method: 'POST',
        body: JSON.stringify({
          ...created,
          leaders: [{ userId: 'nao-existe', name: 'Caio' }],
        }),
      }),
      { params: Promise.resolve({ slugOrId: created.slug }) }
    );
    expect(saved.status).toBe(200);
    const after = await saved.json();
    expect(after.worshipLeader).toBe('Caio');
    expect(after.leaders).toEqual([{ userId: null, name: 'Caio' }]);
    expect(await prisma.serviceLeader.count()).toBe(1);
  });

  it('cliente antigo, que só manda o texto, vira um dirigente sem conta; culto antigo sem lista é lido assim', async () => {
    const res = await POST(
      new Request('http://localhost/api/services', {
        method: 'POST',
        body: body({ worshipLeader: 'Hugo' }),
      })
    );
    expect((await res.json()).leaders).toEqual([{ userId: null, name: 'Hugo' }]);

    await prisma.service.create({
      data: { slug: 'antigo', title: 'Antigo', date: new Date('2020-01-01'), worshipLeader: 'Ana e Caio', plan },
    });
    const old = await (
      await GET_ONE(new Request('http://localhost/api/services/antigo'), { params: Promise.resolve({ slugOrId: 'antigo', arrangementId: 'default' }) })
    ).json();
    expect(old.leaders).toEqual([{ userId: null, name: 'Ana e Caio' }]);
  });

  it('apagar a conta mantém o nome do dirigente', async () => {
    const r = await POST(
      new Request('http://localhost/api/services', {
        method: 'POST',
        body: body({ leaders: [{ userId: hugo.id, name: 'Hugo Lima' }] }),
      })
    );
    expect(r.status).toBe(200);
    await prisma.user.delete({ where: { id: hugo.id } });
    const row = await prisma.serviceLeader.findFirstOrThrow();
    expect(row.userId).toBeNull();
    expect(row.name).toBe('Hugo Lima');
  });
});

describe('editar dados pela lista (PATCH)', () => {
  it('troca os dirigentes, deriva o texto e a lista passa a devolver as pessoas', async () => {
    const created = await (
      await POST(new Request('http://localhost/api/services', { method: 'POST', body: body({ worshipLeader: 'Antigo' }) }))
    ).json();

    const res = await PATCH_ONE(
      new NextRequest(`http://localhost/api/services/${created.slug}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: 'Culto',
          date: '2026-12-06T10:00:00Z',
          leaders: [
            { userId: ana.id, name: 'Ana Souza' },
            { userId: null, name: 'Visitante' },
            { userId: 'nao-existe', name: 'Caio' },
          ],
        }),
      }),
      { params: Promise.resolve({ slugOrId: created.slug }) }
    );
    expect(res.status).toBe(200);

    const list = await (await GET(new Request('http://localhost/api/services?view=list'))).json();
    expect(list[0].worshipLeader).toBe('Ana Souza, Visitante e Caio');
    expect(list[0].leaderPeople).toEqual([
      { userId: 'ana', name: 'Ana Souza', image: null },
      { userId: null, name: 'Visitante', image: null },
      { userId: null, name: 'Caio', image: null },
    ]);

    // limpar tudo remove os dirigentes e o texto
    await PATCH_ONE(
      new NextRequest(`http://localhost/api/services/${created.slug}`, { method: 'PATCH', body: JSON.stringify({ leaders: [] }) }),
      { params: Promise.resolve({ slugOrId: created.slug }) }
    );
    const after = await (await GET(new Request('http://localhost/api/services?view=list'))).json();
    expect(after[0].worshipLeader).toBeNull();
    expect(after[0].leaders).toEqual([]);
  });
});

describe('GET /api/people', () => {
  it('exige login e devolve só id, nome e foto', async () => {
    vi.mocked(auth).mockResolvedValueOnce(null);
    expect((await GET_PEOPLE(new Request('http://localhost/api/people'))).status).toBe(401);

    const res = await GET_PEOPLE(new Request('http://localhost/api/people?q=hugo'));
    const people = await res.json();
    expect(people).toEqual([{ id: 'hugo', name: 'Hugo Lima', image: null }]);
    expect(JSON.stringify(people)).not.toContain('@');
  });

  it('campo vazio: quem conduziu cultos publicados da igreja vem primeiro, e liturgia pessoal não conta', async () => {
    await POST(
      new Request('http://localhost/api/services', {
        method: 'POST',
        body: body({ leaders: [{ userId: hugo.id, name: 'Hugo Lima' }] }),
      })
    );
    // Ana conduz só uma liturgia pessoal: não deve aparecer como "recente"
    await POST(
      new Request('http://localhost/api/services', {
        method: 'POST',
        body: body({ slug: 'pessoal-ana', scope: 'PERSONAL', leaders: [{ userId: ana.id, name: 'Ana Souza' }] }),
      })
    );

    const people = await (await GET_PEOPLE(new Request('http://localhost/api/people'))).json();
    // quem está logado (Ana) vem sempre primeiro, depois quem conduziu recentemente (Hugo)
    expect(people.map((p: { id: string }) => p.id)).toEqual(['ana', 'hugo']);
    expect(people[0].me).toBe(true);
    expect(people[0].recent).toBeUndefined();
    expect(people[1].recent).toBe(true);
    expect(people[1].me).toBeUndefined();

    const searched = await (await GET_PEOPLE(new Request('http://localhost/api/people?q=hug'))).json();
    expect(searched).toEqual([{ id: 'hugo', name: 'Hugo Lima', image: null }]);
  });

  it('a própria pessoa aparece primeiro mesmo com muita gente antes dela na ordem alfabética', async () => {
    await prisma.user.createMany({
      data: Array.from({ length: 12 }, (_, i) => ({ id: `u${i}`, email: `u${i}@test.com`, name: `Aaa ${String(i).padStart(2, '0')}` })),
    });
    vi.mocked(auth).mockResolvedValue(session('hugo') as never);
    const people = await (await GET_PEOPLE(new Request('http://localhost/api/people'))).json();
    expect(people[0]).toMatchObject({ id: 'hugo', me: true });
    // sem repetir, e a busca por outro nome não a traz
    expect(people.filter((p: { id: string }) => p.id === 'hugo')).toHaveLength(1);
    const searched = await (await GET_PEOPLE(new Request('http://localhost/api/people?q=aaa 03'))).json();
    expect(searched.map((p: { id: string }) => p.id)).toEqual(['u3']);
  });

  it('para pregador: quem pregou recentemente vem primeiro (pela conta ou pelo nome), não quem conduziu', async () => {
    const sermon = (preacher: string | null, preacherId: string | null) => ({
      startTime: '10:00',
      sections: [
        {
          id: 's',
          type: 'CULTO',
          label: 'Culto',
          order: 1,
          units: [{ clientId: 'u', type: 'SERMAO', order: 1, label: null, metadata: { preacher, preacherId } }],
        },
      ],
    });
    // Hugo conduziu (tabela de dirigentes) mas não pregou; Ana pregou, só com o nome digitado (sem a conta)
    await POST(
      new Request('http://localhost/api/services', {
        method: 'POST',
        body: body({ slug: 'conduzido', leaders: [{ userId: hugo.id, name: 'Hugo Lima' }] }),
      })
    );
    await prisma.service.create({
      data: { slug: 'pregado', title: 'Pregado', date: new Date('2026-12-13'), plan: sermon('ana souza', null) as object },
    });
    // pregação de uma liturgia pessoal não conta
    await prisma.service.create({
      data: { slug: 'pessoal', title: 'Pessoal', scope: 'PERSONAL', date: new Date('2026-12-20'), plan: sermon('Hugo Lima', hugo.id) as object },
    });

    // quem consulta é uma terceira pessoa: a própria pessoa nunca entra como "recente", vem à parte
    await prisma.user.create({ data: { id: 'caio', email: 'caio@test.com', name: 'Caio Reis' } });
    vi.mocked(auth).mockResolvedValue(session('caio') as never);
    const preachers = await (await GET_PEOPLE(new Request('http://localhost/api/people?for=preacher'))).json();
    expect(preachers.filter((p: { recent?: boolean }) => p.recent).map((p: { id: string }) => p.id)).toEqual(['ana']);

    const leaders = await (await GET_PEOPLE(new Request('http://localhost/api/people?for=leader'))).json();
    expect(leaders.filter((p: { recent?: boolean }) => p.recent).map((p: { id: string }) => p.id)).toEqual(['hugo']);
  });

  it('usuário comum, sem perfil, também busca (monta liturgia pessoal)', async () => {
    vi.mocked(auth).mockResolvedValueOnce({
      user: { id: 'ana', email: 'ana@test.com', roles: [] },
      expires: new Date(Date.now() + 60_000).toISOString(),
    } as never);
    expect((await GET_PEOPLE(new Request('http://localhost/api/people'))).status).toBe(200);
  });
});
