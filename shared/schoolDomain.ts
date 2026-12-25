/**
 * Which school an email address belongs to. Teachers with a confirmed address of the same school
 * share its notes and its AI allowance, so a domain that people of many schools have is nobody's.
 */
const SHARED = new Set(
  (
    // Every teacher in Greece can have an address at sch.gr. A school's own are one level down (…@1lyk-x.att.sch.gr).
    'sch.gr users.sch.gr ' +
    'gmail.com googlemail.com me.com mac.com pm.me web.de mail.com mail.ru qq.com 163.com 126.com hey.com fastmail.com duck.com ' +
    'otenet.gr cosmotemail.gr forthnet.gr hol.gr tellas.gr wind.gr nova.gr vodafone.gr freemail.gr in.gr mail.gr pathfinder.gr mycosmos.gr cyta.gr cytanet.com.cy ' +
    'example.com'
  ).split(' ')
);
/** The big providers have an ending for each country: yahoo.gr, hotmail.co.uk. */
const EVERYWHERE = /^(yahoo|ymail|rocketmail|hotmail|outlook|live|msn|windowslive|icloud|aol|gmx|yandex|zoho|proton|protonmail|tutanota|tuta)\.(com?\.)?[a-z]{2,4}$/;

/** The domain of the school, or null for an address that says nothing about a school. */
export function schoolDomainOf(email: string): string | null {
  const domain = email.slice(email.lastIndexOf('@') + 1).toLowerCase().trim();
  return email.includes('@') && domain && !SHARED.has(domain) && !EVERYWHERE.test(domain) ? domain : null;
}

/** One plain address: no name, list, quotes or comment, which a mail server could read as another address. */
export function isPlainEmail(email: string): boolean {
  return email.length <= 254 && /^[\p{L}\p{N}.!#$%&'*+/=?^_`{|}~-]{1,64}@([\p{L}\p{N}]([\p{L}\p{N}-]*[\p{L}\p{N}])?\.)+[\p{L}\p{N}-]{2,}$/u.test(email);
}
