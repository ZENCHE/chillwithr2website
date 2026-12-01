// Partners grid house style: "co founder" and "formerly of", no hyphenated role words.
export function plainRole(role: string): string {
  return role
    .replace(/[¹²³⁴⁵⁶⁷⁸⁹⁰]/g, '')
    .replace(/Co-founder/g, 'co founder')
    .replace(/co-founder/g, 'co founder')
    .replace(/\bex-/g, 'formerly of ')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}
