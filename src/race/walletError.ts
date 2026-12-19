// Viem wraps provider errors. Avoid displaying raw RPC payloads or calldata.
export function walletError(error: unknown) {
  let detail = '';
  for (let i = 0; i < 8 && error && typeof error === 'object'; i++) {
    const e = error as {
      name?: string;
      message?: string;
      code?: number;
      cause?: unknown;
    };
    if (e.code === 4001)
      return 'Cüzdan onayı reddedildi. Hazır olduğunda tekrar dene.';
    detail += ' ' + e.name + ' ' + e.message;
    error = e.cause;
  }
  if (/UserRejected|user (denied|rejected)/i.test(detail))
    return 'Cüzdan onayı reddedildi. Hazır olduğunda tekrar dene.';
  if (/no account|account changed|hesabı değişti/i.test(detail))
    return 'Hesap değişti. Odaya bağladığın hesabı seçip tekrar dene.';
  if (/wrong wallet network|chainMismatch|Monad Testnet .*10143/i.test(detail))
    return 'Cüzdanı Monad Testnet ağına (10143) geçirip tekrar dene.';
  if (
    /timeout|timed out|fetch failed|failed to fetch|HttpRequest/i.test(detail)
  )
    return 'RPC yanıt vermedi. Cüzdandaki işlem durumunu kontrol edip tekrar dene.';
  if (/not finalized/i.test(detail))
    return 'Makbuz henüz kesinleşmedi. Birkaç saniye sonra tekrar doğrula.';
  if (/zaten odada/.test(detail))
    return 'Bu cüzdan zaten odada. Farklı bir hesap seç.';
  if (/bulunamadı/.test(detail))
    return 'Tarayıcı cüzdanı bulunamadı. Cüzdan eklentisini açıp tekrar dene.';
  if (/kontrat adresi|missing code/i.test(detail))
    return 'Testnet kontrat adresini ve ağ yapılandırmasını kontrol et.';
  if (/eşleşmiyor|doğrulanamadı/i.test(detail))
    return 'Zincirdeki tur veya seçim eşleşmedi. Tur bilgilerini kontrol et.';
  return 'İşlem doğrulanamadı. Cüzdanı ve kalan süreyi kontrol edip tekrar dene.';
}
