const CODE_PAYLOAD_LENGTH = 9;
const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const BASE = BigInt(ALPHABET.length);
const SAFE_INTEGER_MODULUS = 1n << 53n;
const SAFE_INTEGER_MASK = SAFE_INTEGER_MODULUS - 1n;
const MAX_SAFE_INTEGER = BigInt(Number.MAX_SAFE_INTEGER);

const toSupportedId = (value, label) => {
  let id;

  if (typeof value === 'bigint') {
    id = value;
  } else if (typeof value === 'number' && Number.isSafeInteger(value)) {
    id = BigInt(value);
  } else if (typeof value === 'string' && /^[1-9]\d*$/.test(value)) {
    id = BigInt(value);
  } else {
    throw new TypeError(`${label} must be a positive safe integer`);
  }

  if (id <= 0n || id > MAX_SAFE_INTEGER) {
    throw new RangeError(`${label} must be a positive safe integer`);
  }

  return id;
};

const encodeBase62 = (value) => {
  let remaining = value;
  let encoded = '';

  do {
    encoded = ALPHABET[Number(remaining % BASE)] + encoded;
    remaining /= BASE;
  } while (remaining > 0n);

  return encoded.padStart(CODE_PAYLOAD_LENGTH, ALPHABET[0]);
};

const decodeBase62 = (value) => {
  let decoded = 0n;

  for (const character of value) {
    const digit = ALPHABET.indexOf(character);
    if (digit < 0) return undefined;
    decoded = decoded * BASE + BigInt(digit);
  }

  return decoded;
};

/**
 * Builds a reversible, fixed-length public code for a positive safe integer id.
 * The permutation obscures sequential ids; it is not encryption or access control.
 *
 * @param {{ prefix: string, label: string, multiplier: bigint, inverse: bigint, offset: bigint }} options
 */
export const createPublicIdCodec = ({ prefix, label, multiplier, inverse, offset }) => {
  const encode = (id) => {
    const source = toSupportedId(id, label);
    const permuted = (source * multiplier + offset) & SAFE_INTEGER_MASK;
    return `${prefix}${encodeBase62(permuted)}`;
  };

  const decode = (code) => {
    if (
      typeof code !== 'string' ||
      code.length !== prefix.length + CODE_PAYLOAD_LENGTH ||
      !code.startsWith(prefix)
    ) {
      return undefined;
    }

    const permuted = decodeBase62(code.slice(prefix.length));
    if (permuted === undefined || permuted > SAFE_INTEGER_MASK) return undefined;

    const source = (((permuted - offset) & SAFE_INTEGER_MASK) * inverse) & SAFE_INTEGER_MASK;
    if (source <= 0n || source > MAX_SAFE_INTEGER) return undefined;

    const id = source.toString();
    return encode(id) === code ? id : undefined;
  };

  return { encode, decode };
};
