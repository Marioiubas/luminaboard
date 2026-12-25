import { foldName, newStudentCode, readStudentCode } from '@shared/studentCode';

/**
 * Who a student is on this device: for each name, one or more people (a shared school computer may
 * see two students called Μαρία), each with their own code.
 */
export interface StudentProfile {
  id: string;
  name: string;
  code: string;
  usedAt: number;
}

const STORE = 'luminaboard:student-profiles:v1';
/** The person sitting at this tab, so two tabs can be two people. */
const TAB = 'luminaboard:student-profile';
const MAX_PROFILES = 60;

/** Works for this page also when the browser blocks storage. */
let memory: StudentProfile[] = [];
let tabId = '';

function load(): StudentProfile[] {
  try {
    const list = JSON.parse(localStorage.getItem(STORE) || '[]') as StudentProfile[];
    if (Array.isArray(list)) memory = list.filter((p) => p && p.id && typeof p.name === 'string' && readStudentCode(p.code));
  } catch {
    // blocked or damaged: what this page knows still counts
  }
  return memory;
}

function save(list: StudentProfile[]): void {
  memory = [...list].sort((a, b) => b.usedAt - a.usedAt).slice(0, MAX_PROFILES);
  try {
    localStorage.setItem(STORE, JSON.stringify(memory));
  } catch {
    // blocked or full
  }
}

function setTab(id: string): void {
  tabId = id;
  try {
    sessionStorage.setItem(TAB, id);
  } catch {
    // blocked
  }
}

function getTab(): string {
  try {
    return sessionStorage.getItem(TAB) || tabId;
  } catch {
    return tabId;
  }
}

/** The person this name means here: the one at this tab, else the last one who used it. */
export function findStudentProfile(name: string): StudentProfile | undefined {
  const key = foldName(name);
  const same = load().filter((p) => foldName(p.name) === key);
  const mine = getTab();
  return same.find((p) => p.id === mine) ?? same.sort((a, b) => b.usedAt - a.usedAt)[0];
}

/** The code of whoever is studying here, if they have ever joined a class on this device. */
export function studentCodeHere(name: string): string | undefined {
  const mine = getTab();
  return (findStudentProfile(name) ?? load().find((p) => p.id === mine))?.code;
}

function add(name: string, code: string): StudentProfile {
  const p: StudentProfile = { id: `p-${newStudentCode().toLowerCase()}`, name: name.trim(), code, usedAt: Date.now() };
  save([p, ...load()]);
  setTab(p.id);
  return p;
}

/** The profile to join with, made now if this name is new here. */
export function studentProfile(name: string): StudentProfile {
  const found = findStudentProfile(name);
  if (!found) return add(name, newStudentCode());
  if (getTab() !== found.id || Date.now() - found.usedAt > 60_000) {
    found.usedAt = Date.now();
    save(load().map((p) => (p.id === found.id ? found : p)));
    setTab(found.id);
  }
  return found;
}

/** Someone else with the same name on a shared computer. */
export function anotherStudent(name: string): StudentProfile {
  return add(name, newStudentCode());
}

/** Continue as on another device. undefined: not a code. */
export function studentWithCode(name: string, typed: string): StudentProfile | undefined {
  const code = readStudentCode(typed);
  if (!code) return undefined;
  const known = load().find((p) => p.code === code && foldName(p.name) === foldName(name));
  if (!known) return add(name, code);
  setTab(known.id);
  return known;
}
