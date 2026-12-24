"""The cryptography the engine uses (BariStore's crypto.py), with every
primitive taken from crypto_native: iOS's own CryptoKit, CommonCrypto and
Security in the app. RSA keys are PKCS#1 DER bytes here, not objects."""

import hashlib
import hmac
import os

from .crypto_native import op


def hkdf(hash_name, ikm, salt, info, length=32):
    prk = hmac.new(salt, ikm, hash_name).digest()
    out, block, counter = b"", b"", 1
    while len(out) < length:
        block = hmac.new(prk, block + info + bytes((counter,)), hash_name).digest()
        out += block
        counter += 1
    return out[:length]


def hkdf_sha512(ikm, salt, info, length=32):
    return hkdf("sha512", ikm, salt, info, length)


def aes_cbc(key, iv, data, encrypt):
    """AES-CBC without padding (`data` a whole number of blocks)."""
    return op("aes-enc" if encrypt else "aes-dec", key, iv, data) if data else b""


def des3_cbc_decrypt(key, iv, data):
    """Triple-DES-CBC without padding (a 24- or 16-byte key), for the
    PKCS#12 archives OpenSSL 1.x and LibreSSL write."""
    if len(key) == 16:
        key += key[:8]
    return op("des3-dec", key, iv, data)


# RFC 2268's PITABLE.
_RC2_PI = bytes.fromhex(
    "d978f9c419ddb5ed28e9fd794aa0d89dc67e37832b76538e624c6488448bfba2"
    "179a59f587b34f1361456d8d09817d32bd8f40eb86b77b0bf09521225c6b4e82"
    "54d66593ce60b21c7356c014a78cf1dc1275ca1f3bbee4d1423dd430a33cb626"
    "6fbf0eda4669075727f21d9bbc944303f811c7f690ef3ee706c3d52fc8661ed7"
    "08e8eade8052eef784aa72ac354d6a2a961ad2715a1549744b9fd05e0418a4ec"
    "c2e0416e0f51cbcc2491af50a1f47039997c3a8523b8b47afc02365b25559731"
    "2d5dfa98e38a92ae05df2910676cbac9d300e6cfe19ea82c6316013f58e289a9"
    "0d38341bab33ffb0bb480c5fb9b1cd2ec5f3db47e5a59c770aa62068fe7fc1ad")


def rc2_cbc_decrypt(key, effective_bits, iv, data):
    """RC2-CBC (RFC 2268) without padding: the certificate bags of the
    PKCS#12 archives OpenSSL 1.x and LibreSSL write use RC2 with 40
    effective bits, which `cryptography` doesn't offer."""
    pi = _RC2_PI
    t = len(key)
    l = bytearray(128)
    l[:t] = key
    for i in range(t, 128):
        l[i] = pi[(l[i - 1] + l[i - t]) & 0xFF]
    t8 = (effective_bits + 7) // 8
    tm = 0xFF % (1 << (8 + effective_bits - 8 * t8))
    l[128 - t8] = pi[l[128 - t8] & tm]
    for i in range(127 - t8, -1, -1):
        l[i] = pi[l[i + 1] ^ l[i + t8]]
    k = [l[2 * i] | (l[2 * i + 1] << 8) for i in range(64)]
    mask, out, prev = 0xFFFF, bytearray(), bytes(iv)
    for at in range(0, len(data), 8):
        block = data[at:at + 8]
        r = [block[0] | block[1] << 8, block[2] | block[3] << 8, block[4] | block[5] << 8, block[6] | block[7] << 8]
        j = 63
        for rounds, mash in ((5, True), (6, True), (5, False)):
            for _ in range(rounds):
                for i, s in ((3, 5), (2, 3), (1, 2), (0, 1)):
                    r[i] = ((r[i] >> s) | (r[i] << (16 - s))) & mask
                    r[i] = (r[i] - k[j] - (r[i - 1] & r[i - 2]) - ((~r[i - 1]) & r[i - 3])) & mask
                    j -= 1
            if mash:
                for i in (3, 2, 1, 0):
                    r[i] = (r[i] - k[r[i - 1] & 63]) & mask
        plain = bytes(b for w in r for b in (w & 0xFF, w >> 8))
        out += bytes(a ^ b for a, b in zip(plain, prev))
        prev = block
    return bytes(out)


def pkcs7_pad(data, block=16):
    n = block - len(data) % block
    return data + bytes((n,)) * n


def pkcs7_unpad(data, block=16):
    n = data[-1] if data else 0
    if not 1 <= n <= block or data[-n:] != bytes((n,)) * n:
        raise ValueError("bad padding")
    return data[:-n]


def aes_gcm_open(key, nonce, sealed, aad=b""):
    """`sealed` is ciphertext + 16-byte tag. Raises ValueError."""
    return op("gcm-open", key, nonce, sealed, aad or b"")


def aes_gcm_seal(key, nonce, plain, aad=b""):
    return op("gcm-seal", key, nonce, plain, aad or b"")


def chacha_seal(key, nonce, plain, aad=b""):
    return op("chacha-seal", key, nonce, plain, aad or b"")


def chacha_open(key, nonce, sealed, aad=b""):
    return op("chacha-open", key, nonce, sealed, aad or b"")


def ed25519_public(seed):
    return op("ed-public", seed)


def ed25519_sign(seed, message):
    return op("ed-sign", seed, message)


def x25519_pair():
    """(private key, its 32-byte public key)."""
    return x25519_private(os.urandom(32))


def x25519_private(raw):
    return bytes(raw), op("x-public", raw)


def x25519_shared(private, peer_public):
    return op("x-shared", private, peer_public)


class chacha:
    """A ChaCha20-Poly1305 key kept for many packets."""

    def __init__(self, key):
        self.key = bytes(key)

    def encrypt(self, nonce, data, aad):
        return op("chacha-seal", self.key, nonce, data, aad or b"")

    def decrypt(self, nonce, sealed, aad):
        return op("chacha-open", self.key, nonce, sealed, aad or b"")


def _tlv(tag, body):
    n = len(body)
    return bytes((tag,)) + (bytes((n,)) if n < 128 else bytes((0x80 | (n.bit_length() + 7) // 8,))
                            + n.to_bytes((n.bit_length() + 7) // 8, "big")) + body


def _read(data, at=0):
    """(tag, body, next) of the DER value at `at`."""
    tag, n, i = data[at], data[at + 1], at + 2
    if n & 0x80:
        k = n & 0x7F
        n, i = int.from_bytes(data[i:i + k], "big"), i + k
    if i + n > len(data):
        raise ValueError("cut short")
    return tag, data[i:i + n], i + n


RSA_OID = bytes.fromhex("300d06092a864886f70d0101010500")


def rsa_generate(bits=2048):
    return op("rsa-new")


def rsa_from_der(der):
    """A PKCS#8 or PKCS#1 DER private key, as PKCS#1. Raises ValueError."""
    der = bytes(der)
    try:
        tag, body, _ = _read(der)
        _, version, at = _read(body)
        if tag != 0x30 or version != b"\0":
            raise ValueError("not a private key")
        tag, _, after = _read(body, at)
        key = der
        if tag == 0x30:
            if body[at:after] != RSA_OID:
                raise ValueError("not an RSA key")
            tag, key, _ = _read(body, after)
            if tag != 0x04:
                raise ValueError("not a private key")
    except IndexError as e:
        raise ValueError("cut short") from e
    op("rsa-public", key)       # raises when it isn't an RSA key
    return key


def rsa_to_der(key):
    """PKCS#8 DER (how signing-key.der is kept)."""
    return _tlv(0x30, b"\x02\x01\x00" + RSA_OID + _tlv(0x04, key))


def rsa_public_pkcs1(key):
    """RSAPublicKey DER (what a certificate's SubjectPublicKeyInfo wraps)."""
    return op("rsa-public", key)


def rsa_size(key):
    """The length of a signature by `key`, in bytes: its modulus's."""
    tag, body, _ = _read(rsa_public_pkcs1(key))
    tag, modulus, _ = _read(body)
    return len(modulus.lstrip(b"\0"))


def rsa_sign_sha256(key, data):
    return op("rsa-sign", key, data)


def sha256(data):
    return hashlib.sha256(data).digest()
