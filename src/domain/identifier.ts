const CROCKFORD_BASE32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

const TIME_LENGTH = 10;
const RANDOM_LENGTH = 16;

/** A source of random bytes; injectable so tests get deterministic identities. */
export type RandomBytes = (length: number) => Uint8Array;

/**
 * Random bytes for a new identity.
 *
 * Hermes does not expose the Web Crypto API, so `Math.random` is the fallback
 * on device. Identity only has to be unique within one local database — nothing
 * is defended against an attacker here — and identifiers are never a security
 * boundary. Where the platform does offer a cryptographic source, it is used.
 */
const defaultRandomBytes: RandomBytes = (length) => {
	const webCrypto = globalThis.crypto;
	if (webCrypto && typeof webCrypto.getRandomValues === 'function') {
		return webCrypto.getRandomValues(new Uint8Array(length));
	}

	const bytes = new Uint8Array(length);
	for (let index = 0; index < length; index += 1) {
		bytes[index] = Math.floor(Math.random() * 256);
	}
	return bytes;
};

let lastTimestamp = -1;
let lastRandom: number[] = [];

/** Writes `value` as a fixed-width Crockford base32 run, most significant first. */
const encode = (value: number, length: number): string => {
	let remainder = value;
	const characters: string[] = [];
	for (let index = 0; index < length; index += 1) {
		characters.unshift(CROCKFORD_BASE32[remainder % 32]);
		remainder = Math.floor(remainder / 32);
	}
	return characters.join('');
};

/**
 * Creates an application-generated identifier.
 *
 * The identifier is a ULID-shaped string — timestamp first, so a lexical sort
 * is a chronological sort, then 80 random bits — prefixed with the record kind
 * for readability in fixtures and fault reports.
 */
export const createIdentifier = (
	prefix: string,
	now: number = Date.now(),
	randomBytes: RandomBytes = defaultRandomBytes
): string => {
	// A clock that moves backwards — an NTP correction, a changed device time —
	// must not mint an id that sorts before the previous one, so the timestamp
	// component is clamped forward and only the random tail advances.
	const timestamp = Math.max(now, lastTimestamp);

	if (timestamp === lastTimestamp) {
		// ULID randomness must move forward within the same millisecond, or two
		// records created in a burst could collide on a low-resolution clock.
		for (let index = lastRandom.length - 1; index >= 0; index -= 1) {
			if (lastRandom[index] < 31) {
				lastRandom[index] += 1;
				break;
			}
			lastRandom[index] = 0;
		}
	} else {
		lastTimestamp = timestamp;
		const bytes = randomBytes(RANDOM_LENGTH);
		lastRandom = Array.from(bytes, (byte) => byte % 32);
	}

	return `${prefix}_${encode(timestamp, TIME_LENGTH)}${lastRandom.map((value) => CROCKFORD_BASE32[value]).join('')}`;
};
