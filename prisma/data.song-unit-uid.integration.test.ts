import { describe, expect, it } from 'vitest';
import prisma from './client';
import { createOrUpdateService, duplicateArrangement } from './data';
import { ClientService } from './models';

// Id estável dos blocos (SongUnit.uid): sobrevive aos salvamentos e segue regras próprias nas cópias.
const uidsOf = async (arrangementId: number) =>
  (await prisma.songUnit.findMany({ where: { arrangementId }, orderBy: { order: 'asc' } })).map((u) => u.uid);

async function songWithArrangement(slug: string) {
  const song = await prisma.song.create({ data: { title: slug, slug, lyrics: '' } });
  const arrangement = await prisma.songArrangement.create({
    data: {
      songId: song.id,
      key: 'C',
      isDefault: true,
      units: {
        create: [
          { type: 'VERSE', content: '[C]Verso', order: 1 },
          { type: 'CHORUS', content: '[G]Refrão', order: 2 },
        ],
      },
    },
  });
  return { song, arrangement };
}

describe('SongUnit.uid', () => {
  it('o banco dá um uid a quem grava sem ele (código anterior, seeds), diferente em cada bloco', async () => {
    const { arrangement } = await songWithArrangement('uid-default');
    const uids = await uidsOf(arrangement.id);
    expect(uids).toHaveLength(2);
    expect(uids.every((u) => u.length > 0)).toBe(true);
    expect(new Set(uids).size).toBe(2);
  });

  it('duplicar o arranjo gera uids novos (é outro arranjo)', async () => {
    const { arrangement } = await songWithArrangement('uid-duplicar');
    const copy = await duplicateArrangement(arrangement.id);
    const original = await uidsOf(arrangement.id);
    const duplicated = await uidsOf(copy.id!);
    expect(duplicated).toHaveLength(2);
    expect(duplicated.some((u) => original.includes(u))).toBe(false);
  });

  it('a cópia da liturgia herda os uids do original; bloco sem uid (rascunho antigo) ganha um', async () => {
    const { song, arrangement } = await songWithArrangement('uid-liturgia');
    const original = await uidsOf(arrangement.id);
    const service: ClientService = {
      slug: 'culto-uid',
      title: 'Culto',
      worshipLeader: null,
      date: new Date('2026-01-01'),
      isDeleted: false,
      plan: {
        sections: [
          {
            id: 's1',
            type: 'CULTO',
            label: 'Louvor',
            order: 1,
            units: [
              {
                clientId: 'u1',
                type: 'SONG',
                arrangementId: null,
                semitoneTranspose: 0,
                order: 1,
                arrangement: {
                  songId: song.id,
                  originalArrangementId: arrangement.id,
                  key: 'C',
                  name: null,
                  units: [
                    { type: 'VERSE', content: '[C]Verso', order: 1, notes: null, repeatCount: 1, uid: original[0] },
                    { type: 'CHORUS', content: '[G]Refrão', order: 2, notes: null, repeatCount: 1 },
                  ],
                } as never,
              },
            ],
          },
        ],
      },
    };
    const saved = await createOrUpdateService(service);
    const copyId = saved.plan!.sections[0].units[0].arrangementId!;
    const copy = await uidsOf(copyId);
    expect(copy[0]).toBe(original[0]);
    expect(copy[1]).toBeTruthy();
    expect(copy[1]).not.toBe(copy[0]);
  });
});
