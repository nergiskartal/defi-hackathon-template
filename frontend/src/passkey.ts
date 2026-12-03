import { WebAuthnP256 } from 'ox'
import { bytesToHex, concat, pad, sha256, stringToBytes, type Hex } from 'viem'

/** The guardian passkey's public key, as the vault stores it (bytes32 x, bytes32 y). */
export type GuardianKey = { credentialId: string; x: Hex; y: Hex }

/** The WebAuthnAuth struct GuardVault's guardian functions take (OpenZeppelin WebAuthn). */
export type WebAuthnAuth = {
  r: Hex
  s: Hex
  challengeIndex: bigint
  typeIndex: bigint
  authenticatorData: Hex
  clientDataJSON: string
}

/**
 * Creates a new passkey ("güvenlik anahtarı"). The browser offers this device's
 * Face ID / fingerprint / Windows Hello, or "use another device" (QR code for a phone).
 * The private key never leaves the authenticator; we only get the public key.
 */
export async function createGuardianKey(label: string): Promise<GuardianKey> {
  const userId = crypto.getRandomValues(new Uint8Array(16))
  const credential = await WebAuthnP256.createCredential({
    name: label,
    user: { id: userId, name: label, displayName: label },
    authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
  })
  // ox returns the coordinates as hex strings; normalise to exactly 32 bytes each.
  const { x, y } = credential.publicKey
  return {
    credentialId: credential.id,
    x: pad(x, { size: 32 }),
    y: pad(y, { size: 32 }),
  }
}

/**
 * Asks the passkey to sign a 32-byte challenge (from GuardVault.challengeFor).
 * Requires user verification (biometric/PIN), which the contract also checks.
 */
export async function signWithGuardian(challenge: Hex, credentialId?: string): Promise<WebAuthnAuth> {
  const { metadata, signature } = await WebAuthnP256.sign({
    challenge,
    ...(credentialId ? { credentialId } : {}),
    userVerification: 'required',
  })
  const { challengeIndex, typeIndex } = metadata
  if (challengeIndex === undefined || typeIndex === undefined || challengeIndex < 0 || typeIndex < 0) {
    throw new Error('Tarayıcının döndürdüğü imza verisi eksik.')
  }
  return {
    r: signature.r,
    s: signature.s,
    challengeIndex: BigInt(challengeIndex),
    typeIndex: BigInt(typeIndex),
    authenticatorData: metadata.authenticatorData,
    clientDataJSON: metadata.clientDataJSON,
  }
}

/** The digest a WebAuthn signature covers: sha256(authenticatorData || sha256(clientDataJSON)). */
export function webAuthnDigest(auth: WebAuthnAuth): Hex {
  const clientHash = sha256(stringToBytes(auth.clientDataJSON))
  return sha256(concat([auth.authenticatorData, clientHash]))
}

/** Input for the P-256 precompile: hash || r || s || x || y (160 bytes). */
export function precompileInput(auth: WebAuthnAuth, key: Pick<GuardianKey, 'x' | 'y'>): Hex {
  return concat([webAuthnDigest(auth), auth.r, auth.s, key.x, key.y])
}

export function randomChallenge(): Hex {
  return bytesToHex(crypto.getRandomValues(new Uint8Array(32)))
}

export function isPasskeySupported(): boolean {
  return typeof window !== 'undefined' && !!window.PublicKeyCredential && !!navigator.credentials
}
