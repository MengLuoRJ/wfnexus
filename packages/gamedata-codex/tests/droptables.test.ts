import { describe, expect, it } from 'vitest'
import { indexRelicBlocks, parseDroptables, parseRelicLocations, parseRelicRefinementBlocks, relicBlocksFromSections } from '../src/sources/droptables.js'

const FIXTURE = `
<h3 id="relicRewards">Relics:</h3>
<table>
<tr><th colspan="2">Axi A1 Relic (Intact)</th></tr>
<tr><td>Akstiletto Prime Barrel</td><td>Uncommon (11.00%)</td></tr>
<tr><td>Nikana Prime Blueprint</td><td>Rare (2.00%)</td></tr>
<tr class="blank-row"><td class="blank-row" colspan="2"></td></tr>
<tr><th colspan="2">Axi A1 Relic (Exceptional)</th></tr>
<tr><td>Akstiletto Prime Barrel</td><td>Uncommon (13.00%)</td></tr>
<tr><td>Nikana Prime Blueprint</td><td>Rare (4.00%)</td></tr>
<tr><th colspan="2">Axi A1 Relic (Flawless)</th></tr>
<tr><td>Akstiletto Prime Barrel</td><td>Uncommon (17.00%)</td></tr>
<tr><td>Nikana Prime Blueprint</td><td>Rare (6.00%)</td></tr>
<tr><th colspan="2">Axi A1 Relic (Radiant)</th></tr>
<tr><td>Akstiletto Prime Barrel</td><td>Uncommon (20.00%)</td></tr>
<tr><td>Nikana Prime Blueprint</td><td>Rare (10.00%)</td></tr>
</table>
<h3 id="keyRewards">Keys:</h3>
<table><tr><th colspan="2">Other section</th></tr></table>
`

describe('official droptables relic parser', () => {
  it('parses refinement blocks with rarities and chances', () => {
    const blocks = parseRelicRefinementBlocks(FIXTURE)
    expect(blocks).toHaveLength(4)
    expect(blocks[0]).toEqual({
      baseName: 'Axi A1',
      state: 'Intact',
      rewards: [
        { name: 'Akstiletto Prime Barrel', rarity: 'Uncommon', chance: 11 },
        { name: 'Nikana Prime Blueprint', rarity: 'Rare', chance: 2 },
      ],
    })
    const indexed = indexRelicBlocks(blocks)
    expect(indexed.get('Axi A1')?.Radiant).toEqual([
      { name: 'Akstiletto Prime Barrel', rarity: 'Uncommon', chance: 20 },
      { name: 'Nikana Prime Blueprint', rarity: 'Rare', chance: 10 },
    ])
  })

  it('returns empty list when section is missing', () => {
    expect(parseRelicRefinementBlocks('<html><body>nothing</body></html>')).toEqual([])
  })
})

const SECTION_FIXTURE = `
<h3 id="missionRewards">Missions:</h3>
<table>
<tr><th colspan="2">Mercury/Apollodorus (Survival)</th></tr>
<tr><th colspan="2">Rotation A</th></tr>
<tr><td>Serration</td><td>Rare (7.69%)</td></tr>
<tr><td>Lith A1 Relic</td><td>Uncommon (11.00%)</td></tr>
<tr><th colspan="2">Rotation B</th></tr>
<tr><td>Lith A1 Relic</td><td>Rare (2.00%)</td></tr>
</table>
<h3 id="relicByAvatar">Relic Drops by Source:</h3>
<table>
<tr><th>Hemocyte</th><th colspan="2">Relic Drop Chance: 20.00%</th></tr>
<tr><td></td><td>Lith A1 Relic</td><td>Uncommon (12.91%)</td></tr>
</table>
<h3 id="blueprintByDrop">Blueprint/Item Drops by Blueprint/Item:</h3>
<table>
<tr><th colspan="3">Braton Blueprint</th></tr>
<tr><th>Source</th><th>Blueprint/Item Drop Chance</th><th>Chance</th></tr>
<tr><td>Taro Crewship (Level 51 - 100)</td><td>20.00%</td><td>Uncommon (10.00%)</td></tr>
</table>
<h3 id="relicRewards">Relics:</h3>
<table>
<tr><th colspan="2">Axi A1 Relic (Intact)</th></tr>
<tr><td>Akstiletto Prime Barrel</td><td>Uncommon (11.00%)</td></tr>
</table>
`

describe('official droptables generic parser', () => {
  it('parses grouped, source-grouped and item-grouped tables', () => {
    const sections = parseDroptables(SECTION_FIXTURE)
    expect(sections.map((s) => s.id)).toEqual([
      'missionRewards',
      'relicByAvatar',
      'blueprintByDrop',
      'relicRewards',
    ])
    const mission = sections[0]?.entries ?? []
    expect(mission).toHaveLength(3)
    expect(mission[0]).toMatchObject({
      item: 'Serration',
      rarity: 'Rare',
      chance: 7.69,
      source: 'Mercury/Apollodorus (Survival)',
      rotation: 'Rotation A',
    })
    const bySource = sections[1]?.entries[0]
    expect(bySource).toMatchObject({
      item: 'Lith A1 Relic',
      source: 'Hemocyte',
      dropChance: 20,
      chance: 12.91,
    })
    const itemGrouped = sections[2]?.entries[0]
    expect(itemGrouped).toMatchObject({
      item: 'Braton Blueprint',
      source: 'Taro Crewship (Level 51 - 100)',
      dropChance: 20,
      rarity: 'Uncommon',
      chance: 10,
    })
  })

  it('derives relic locations and blocks from generic sections', () => {
    const sections = parseDroptables(SECTION_FIXTURE)
    const locations = parseRelicLocations(sections)
    expect(locations.get('lith a1')).toEqual([
      { location: 'Mercury/Apollodorus (Survival), Rotation A', chance: 11 },
      { location: 'Mercury/Apollodorus (Survival), Rotation B', chance: 2 },
      { location: 'Hemocyte', chance: 12.91 },
    ])
    const blocks = relicBlocksFromSections(sections)
    expect(blocks).toEqual([
      {
        baseName: 'Axi A1',
        state: 'Intact',
        rewards: [{ name: 'Akstiletto Prime Barrel', rarity: 'Uncommon', chance: 11 }],
      },
    ])
  })
})
