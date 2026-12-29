import type { EndingId, SectorId } from '../types';

export interface FragmentNarrative {
  id: string;
  sectorId: SectorId;
  title: string;
  speaker: string;
  timestamp: string;
  memory: string;
  evidenceTag: string;
}

export interface EchoNarrative {
  id: string;
  sectorId: SectorId;
  title: string;
  speaker: string;
  memory: string;
  pos: { x: number; y: number; z: number };
}

export interface EndingDefinition {
  id: EndingId;
  title: string;
  subtitle: string;
  summary: string;
  hidden?: boolean;
  clockEnd: string;
  dawnMix: number;
  exposure: number;
  rainSpeedMult: number;
  captions: string[];
}

export const TOTAL_ECHOES = 6;
export const HIDDEN_ENDING_ECHO_REQ = 3;

export const FRAGMENT_RECORDS: Record<string, FragmentNarrative> = {
  s1_f1: {
    id: 's1_f1',
    sectorId: 1,
    title: 'Fragment I — Echo',
    speaker: 'ELARA VANCE // DIRECTOR',
    timestamp: '02:14:19 AM',
    memory:
      'If the containment grid fails, the city will not survive impact. AFTERLIGHT was never a weapon—it was a shelter built out of a single second.',
    evidenceTag: 'ORIGIN',
  },
  s1_f2: {
    id: 's1_f2',
    sectorId: 1,
    title: 'Fragment II — Pulse',
    speaker: 'CIVIC RELAY 07',
    timestamp: '02:16:48 AM',
    memory:
      'Twelve thousand neural signatures locked into the Still state. Rain suspension confirmed. Do not wake anyone until the outer sky clears.',
    evidenceTag: 'PRESERVATION',
  },
  s1_f3: {
    id: 's1_f3',
    sectorId: 1,
    title: 'Fragment III — Drift',
    speaker: 'DIVER-07 // SELF-LOG',
    timestamp: '02:17:00 AM',
    memory:
      'My hand is shaking against the terminal glass. If I forget who I am when the clock restarts, follow the amber fragments back to me.',
    evidenceTag: 'IDENTITY',
  },
  s2_f1: {
    id: 's2_f1',
    sectorId: 2,
    title: 'Fragment IV — Tide',
    speaker: 'ARCHIVE MONITOR',
    timestamp: '02:17:02 AM',
    memory:
      'Sub-level pumps stalled in Still time. When water stops falling, memory begins to pool. Those who listen closely can hear the sleepers dreaming.',
    evidenceTag: 'ARCHIVE',
  },
  s2_f2: {
    id: 's2_f2',
    sectorId: 2,
    title: 'Fragment V — Memory',
    speaker: 'ELARA VANCE // PRIVATE',
    timestamp: '02:17:03 AM',
    memory:
      'We promised them tomorrow, not an endless night. Keeping the network sealed saves their bodies from silence—but robs them of change.',
    evidenceTag: 'CONFLICT',
  },
  s2_f3: {
    id: 's2_f3',
    sectorId: 2,
    title: 'Fragment VI — Cipher',
    speaker: 'CORE ARCHITECT // MARA',
    timestamp: '02:17:04 AM',
    memory:
      'There is a third key buried in the echoes. If someone gathers every fragment and refuses both binaries, the city can wake without erasing what it learned.',
    evidenceTag: 'SYNTHESIS',
  },
  s3_f1: {
    id: 's3_f1',
    sectorId: 3,
    title: 'Fragment VII — Core',
    speaker: 'GEOTHERMAL CONTROL',
    timestamp: '02:17:05 AM',
    memory:
      'Reactor heat stabilized inside a looped microsecond. Any diver standing at the summit holds the fate of both states—Still and Afterlight.',
    evidenceTag: 'REACTOR',
  },
  s3_f2: {
    id: 's3_f2',
    sectorId: 3,
    title: 'Fragment VIII — Arc',
    speaker: 'ELARA VANCE // LAST ENTRY',
    timestamp: '02:17:06 AM',
    memory:
      'You are not an intruder, Vesper. You were the continuity diver we sent inside to decide whether humanity should wake, rest, or become something new.',
    evidenceTag: 'REVELATION',
  },
  s3_f3: {
    id: 's3_f3',
    sectorId: 3,
    title: 'Fragment IX — Dawn',
    speaker: 'DIVER-07 // VESPER',
    timestamp: '02:17:07 AM',
    memory:
      'Now I remember why I left the amber trails behind. The signal is complete. Every step through the rain led to this choice.',
    evidenceTag: 'FINALE',
  },
};

export const ECHO_RECORDS: EchoNarrative[] = [
  {
    id: 's1_e1',
    sectorId: 1,
    title: 'Echo 01 — The Stopped Crosswalk',
    speaker: 'MEMORY TRACE // CITIZEN',
    memory:
      'Two figures frozen mid-reach beneath a flickering amber lamp. Even in Still time, the warmth of their hands refuses to fade.',
    pos: { x: 4.5, y: 0.0, z: 9.2 },
  },
  {
    id: 's1_e2',
    sectorId: 1,
    title: 'Echo 02 — Vance’s Warning',
    speaker: 'MEMORY TRACE // ELARA',
    memory:
      '"The city cannot stay at 02:17 forever. Listen to the archive echoes before you touch the core."',
    pos: { x: -4.2, y: 0.0, z: 54.0 },
  },
  {
    id: 's2_e1',
    sectorId: 2,
    title: 'Echo 03 — The Submerged Chorus',
    speaker: 'MEMORY TRACE // ARCHIVIST',
    memory:
      'Hundreds of recorded voices hum softly beneath the surface: "We asked to survive the night, not to forget how rain sounds."',
    pos: { x: 4.2, y: 0.2, z: 13.5 },
  },
  {
    id: 's2_e2',
    sectorId: 2,
    title: 'Echo 04 — Mara’s Third Key',
    speaker: 'MEMORY TRACE // MARA',
    memory:
      '"A binary switch only gives you loss. Synthesis binds Still and Afterlight together—let memory step forward into dawn."',
    pos: { x: 4.2, y: 0.4, z: 31.8 },
  },
  {
    id: 's3_e1',
    sectorId: 3,
    title: 'Echo 05 — Diver-07 Footprint',
    speaker: 'MEMORY TRACE // VESPER',
    memory:
      'Your own reflection stares back from the reactor glass, whispering the password you forgot before waking in the street.',
    pos: { x: 4.6, y: 0.0, z: 8.2 },
  },
  {
    id: 's3_e2',
    sectorId: 3,
    title: 'Echo 06 — The Unbroken Second',
    speaker: 'MEMORY TRACE // CORE',
    memory:
      'With every fragment and echo aligned, the core unlocks a hidden harmonic path: neither waking in shock nor dissolving into silence.',
    pos: { x: -3.2, y: 3.2, z: 60.2 },
  },
];

export const ENDING_DEFINITIONS: Record<EndingId, EndingDefinition> = {
  awakening: {
    id: 'awakening',
    title: 'The Awakening',
    subtitle: 'RESTORE THE NETWORK',
    summary:
      'Restart the city grid immediately. The clock ticks to 02:18 AM and the citizens wake, carrying the weight of the night with them.',
    clockEnd: '02:18',
    dawnMix: 0.72,
    exposure: 1.42,
    rainSpeedMult: 2.0,
    captions: [
      'You restore the AFTERLIGHT network.',
      '02:18 AM — Suspended rain crashes down across the skyline.',
      'Twelve thousand lights flicker back to life. The city wakes, scarred but alive.',
    ],
  },
  silence: {
    id: 'silence',
    title: 'The Silence',
    subtitle: 'SHUT DOWN THE NETWORK',
    summary:
      'Power down the core gently and let the frozen second end without forcing a fragile return. Peace replaces the loop.',
    clockEnd: '02:17',
    dawnMix: 0.12,
    exposure: 0.92,
    rainSpeedMult: 0.35,
    captions: [
      'You pull the breakers on the geothermal core.',
      'One by one, the amber beacons soften into quiet indigo.',
      'No alarms ring. The last signal fades peacefully into the rain.',
    ],
  },
  afterlight: {
    id: 'afterlight',
    title: 'The Afterlight',
    subtitle: 'HIDDEN SYNTHESIS ENDING',
    summary:
      'Bind Still and Afterlight together using the evidence uncovered across every sector. The city steps forward with every memory intact.',
    hidden: true,
    clockEnd: '02:18',
    dawnMix: 1.0,
    exposure: 1.54,
    rainSpeedMult: 1.6,
    captions: [
      'Guided by every fragment and echo, you refuse the binary choice.',
      '02:18 AM — Still and Afterlight weave into a single living horizon.',
      'The rain turns to gold-lit dawn. Nobody is forgotten. Vesper finally rests.',
    ],
  },
};

export function getFragmentRecord(id: string): FragmentNarrative | undefined {
  return FRAGMENT_RECORDS[id];
}

export function getEchoesForSector(sectorId: SectorId): EchoNarrative[] {
  return ECHO_RECORDS.filter((e) => e.sectorId === sectorId);
}
