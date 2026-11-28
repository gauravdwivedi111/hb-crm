// Indian Number to Words converter supporting Crores, Lakhs, Thousands, Hundreds, Rupees and Paise
// Example: 111421.55 -> "Rupees One Lakh Eleven Thousand Four Hundred Twenty One and Fifty Five Paise Only."

export function numberToWordsINR(amount: number): string {
  if (isNaN(amount) || amount === 0) {
    return 'Rupees Zero Only.';
  }

  const isNegative = amount < 0;
  const absAmount = Math.abs(amount);

  const rupees = Math.floor(absAmount);
  const paise = Math.round((absAmount - rupees + Number.EPSILON) * 100);

  const ones = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
    'Seventeen', 'Eighteen', 'Nineteen'
  ];
  const tens = [
    '', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'
  ];

  function convertBelowThousand(n: number): string {
    let str = '';
    if (n >= 100) {
      str += ones[Math.floor(n / 100)] + ' Hundred ';
      n %= 100;
    }
    if (n >= 20) {
      str += tens[Math.floor(n / 10)] + ' ';
      n %= 10;
    }
    if (n > 0) {
      str += ones[n] + ' ';
    }
    return str.trim();
  }

  function convertInteger(num: number): string {
    if (num === 0) return 'Zero';
    let words = '';
    const crore = Math.floor(num / 10000000);
    let remainder = num % 10000000;
    const lakh = Math.floor(remainder / 100000);
    remainder = remainder % 100000;
    const thousand = Math.floor(remainder / 1000);
    remainder = remainder % 1000;

    if (crore > 0) {
      words += convertBelowThousand(crore) + ' Crore ';
    }
    if (lakh > 0) {
      words += convertBelowThousand(lakh) + ' Lakh ';
    }
    if (thousand > 0) {
      words += convertBelowThousand(thousand) + ' Thousand ';
    }
    if (remainder > 0) {
      words += convertBelowThousand(remainder);
    }
    return words.trim();
  }

  const rupeeWords = rupees > 0 ? convertInteger(rupees) : 'Zero';
  let result = `Rupees ${rupeeWords}`;

  if (paise > 0) {
    const paiseWords = convertBelowThousand(paise);
    result += ` and ${paiseWords} Paise`;
  }

  result += ' Only.';

  return isNegative ? `Minus ${result}` : result;
}
