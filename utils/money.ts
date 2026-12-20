/**
 * The catalogue prints money as "Rs. 500". Assertions on money must compare
 * numbers, not strings: "Rs. 1000" and "Rs. 1,000" are the same amount, and a
 * string comparison would also hide an arithmetic error behind formatting.
 */
const RUPEE_PATTERN = /^Rs\.\s*([\d,]+)$/;

export function parseRupees(text: string): number {
  const match = RUPEE_PATTERN.exec(text.trim());
  if (!match || match[1] === undefined) {
    throw new Error(`Expected a rupee amount like "Rs. 500", received "${text}"`);
  }
  return Number(match[1].replace(/,/g, ''));
}

export function formatRupees(amount: number): string {
  return `Rs. ${amount}`;
}

export function sumAmounts(amounts: number[]): number {
  // Integer paise/cents are not used on this site: every price is a whole rupee.
  return amounts.reduce((total, amount) => total + amount, 0);
}
