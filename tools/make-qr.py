# QR-код на сайт GitHub Pages: python tools/make-qr.py
import qrcode
URL = "https://vadymchernysh.github.io/napoli/"
qr = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, box_size=12, border=4)
qr.add_data(URL)
qr.make(fit=True)
qr.make_image(fill_color="#0d3b66", back_color="white").save("qr.png")
print("qr.png ->", URL)
