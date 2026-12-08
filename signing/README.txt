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

Firebase Auth (google_sign_in) fingerprints for kidtok-upload-certificate.pem:
- Android package name: app.lumiclip.family
- Key alias: kidtok-upload
- SHA-1:   7A:B1:AE:BF:AE:7B:35:2A:88:CF:06:9B:8D:C6:AD:18:CA:26:94:2C
- SHA-256: AD:F9:08:9E:B8:31:7C:3E:35:F8:2A:59:C4:B4:42:E0:00:C4:3E:14:84:FF:C4:36:B2:89:C7:FA:73:A1:9A:16

Notes:
- Register BOTH SHA-1 and SHA-256 on the Android app (app.lumiclip.family) in Firebase Console -> Project settings -> Your apps -> Android.
- If distributed via Google Play with Play App Signing enabled, also add Play Console's "App signing key certificate" SHA-1 and SHA-256 in Firebase Console.
- Web Google Sign-In does NOT use SHA-1/SHA-256; it uses Authorized domains in Firebase Console -> Authentication -> Settings -> Authorized domains.

