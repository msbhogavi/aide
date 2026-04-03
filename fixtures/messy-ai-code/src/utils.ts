export function processData(data: unknown[]): string[] {
  const result: string[] = [];
  for (let i = 0; i < data.length; i++) {
    const item = data[i];
    if (item !== null && item !== undefined) {
      if (typeof item === 'string') {
        if (item.length > 0) {
          if (item.trim().length > 0) {
            result.push(item.trim());
          }
        }
      } else if (typeof item === 'number') {
        if (!isNaN(item)) {
          if (isFinite(item)) {
            result.push(String(item));
          }
        }
      } else if (typeof item === 'object') {
        if (item !== null) {
          const str = JSON.stringify(item);
          if (str !== '{}' && str !== '[]') {
            result.push(str);
          }
        }
      }
    }
  }
  return result;
}

export function formatUserName(first: string, last: string, middle?: string): string {
  let result = '';
  if (first) {
    result = first;
  }
  if (middle) {
    result = result + ' ' + middle;
  }
  if (last) {
    result = result + ' ' + last;
  }
  return result;
}

export function calculateDiscount(price: number, discountPercent: number): number {
  if (price < 0) {
    return 0;
  }
  if (discountPercent < 0) {
    return price;
  }
  if (discountPercent > 100) {
    return 0;
  }
  const discount = price * (discountPercent / 100);
  const finalPrice = price - discount;
  return Math.round(finalPrice * 100) / 100;
}
