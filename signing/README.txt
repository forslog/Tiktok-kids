KidTok permanent Android upload key backup

Files:
- release.keystore.p12.enc: encrypted PKCS12 upload keystore.
- release.keystore.p12.enc.sha256: SHA-256 checksum of the encrypted backup.
- kidtok-upload-certificate.pem: public upload certificate for Google Play Console.

The encryption password is the GitHub Actions secret ANDROID_KEYSTORE_MASTER_PASSWORD.
It is NOT stored in this repository or in the backup artifact.

Restore on a trusted computer:
  openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 \
    -in release.keystore.p12.enc -out release.keystore.p12 \
    -pass env:ANDROID_KEYSTORE_MASTER_PASSWORD

Verify:
  keytool -list -v -storetype PKCS12 -keystore release.keystore.p12 \
    -alias kidtok-upload

Keep at least two offline copies of the encrypted file and the password separately.
Never regenerate this key after registering its certificate with Google Play.
