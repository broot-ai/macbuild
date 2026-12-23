"""The primitives crypto.py needs, on iOS's own CryptoKit, CommonCrypto and
Security (through `cv_native`, Bridge.c), and on the `cryptography` package
where there's no iOS (tests on a computer). Everything is bytes in, bytes out."""

try:
    import cv_native

    def op(name, *args):
        r = cv_native.call(name, *args)
        if r is None:
            raise ValueError("%s failed" % name)
        return r
except ImportError:
    from cryptography.hazmat.primitives import hashes, serialization as ser
    from cryptography.hazmat.primitives.asymmetric import ed25519, padding, rsa, x25519
    from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM, ChaCha20Poly1305
    from cryptography.hazmat.decrepit.ciphers.algorithms import TripleDES

    _raw = (ser.Encoding.Raw, ser.PublicFormat.Raw)

    def _cbc(alg, iv, data, enc):
        c = Cipher(alg, modes.CBC(iv))
        c = c.encryptor() if enc else c.decryptor()
        return c.update(data) + c.finalize()

    def _rsa(der):
        return ser.load_der_private_key(der, None)

    _ops = {
        "aes-enc": lambda k, iv, d: _cbc(algorithms.AES(k), iv, d, True),
        "aes-dec": lambda k, iv, d: _cbc(algorithms.AES(k), iv, d, False),
        "des3-dec": lambda k, iv, d: _cbc(TripleDES(k), iv, d, False),
        "gcm-seal": lambda k, n, d, a: AESGCM(k).encrypt(n, d, a),
        "gcm-open": lambda k, n, d, a: AESGCM(k).decrypt(n, d, a),
        "chacha-seal": lambda k, n, d, a: ChaCha20Poly1305(k).encrypt(n, d, a),
        "chacha-open": lambda k, n, d, a: ChaCha20Poly1305(k).decrypt(n, d, a),
        "ed-public": lambda s: ed25519.Ed25519PrivateKey.from_private_bytes(s).public_key().public_bytes(*_raw),
        "ed-sign": lambda s, m: ed25519.Ed25519PrivateKey.from_private_bytes(s).sign(m),
        "x-public": lambda s: x25519.X25519PrivateKey.from_private_bytes(s).public_key().public_bytes(*_raw),
        "x-shared": lambda s, p: x25519.X25519PrivateKey.from_private_bytes(s).exchange(
            x25519.X25519PublicKey.from_public_bytes(p)),
        "rsa-new": lambda: rsa.generate_private_key(65537, 2048).private_bytes(
            ser.Encoding.DER, ser.PrivateFormat.TraditionalOpenSSL, ser.NoEncryption()),
        "rsa-public": lambda k: _rsa(k).public_key().public_bytes(ser.Encoding.DER, ser.PublicFormat.PKCS1),
        "rsa-sign": lambda k, d: _rsa(k).sign(d, padding.PKCS1v15(), hashes.SHA256()),
    }

    def op(name, *args):
        try:
            return _ops[name](*(bytes(a) for a in args))
        except Exception as e:
            raise ValueError("%s failed" % name) from e
