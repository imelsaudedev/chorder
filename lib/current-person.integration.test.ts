import { auth } from '@/auth';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import prisma from '../prisma/client';
import { getCurrentPerson } from './current-person';

vi.mock('@/auth', () => ({ auth: vi.fn() }));

const session = (image?: string) =>
  ({ user: { id: 'tiago', name: 'Tiago', email: 'tiago@test.com', image, roles: [] }, expires: new Date(Date.now() + 60_000).toISOString() }) as never;

beforeEach(async () => {
  await prisma.user.deleteMany();
});

describe('getCurrentPerson', () => {
  it('sem foto no banco, grava a do login para as listas também mostrarem', async () => {
    await prisma.user.create({ data: { id: 'tiago', email: 'tiago@test.com', name: 'Tiago' } });
    vi.mocked(auth).mockResolvedValue(session('https://exemplo.test/tiago.jpg'));
    expect(await getCurrentPerson()).toEqual({ id: 'tiago', name: 'Tiago', image: 'https://exemplo.test/tiago.jpg' });
    expect((await prisma.user.findUnique({ where: { id: 'tiago' } }))?.image).toBe('https://exemplo.test/tiago.jpg');
  });

  it('foto já gravada não é trocada pela do login', async () => {
    await prisma.user.create({ data: { id: 'tiago', email: 'tiago@test.com', name: 'Tiago', image: 'https://exemplo.test/minha.jpg' } });
    vi.mocked(auth).mockResolvedValue(session('https://exemplo.test/google.jpg'));
    expect((await getCurrentPerson())?.image).toBe('https://exemplo.test/minha.jpg');
    expect((await prisma.user.findUnique({ where: { id: 'tiago' } }))?.image).toBe('https://exemplo.test/minha.jpg');
  });

  it('sem login ou sem foto em lugar nenhum, não inventa nada', async () => {
    await prisma.user.create({ data: { id: 'tiago', email: 'tiago@test.com', name: 'Tiago' } });
    vi.mocked(auth).mockResolvedValue(session());
    expect((await getCurrentPerson())?.image).toBeNull();
    vi.mocked(auth).mockResolvedValue(null as never);
    expect(await getCurrentPerson()).toBeNull();
  });
});
