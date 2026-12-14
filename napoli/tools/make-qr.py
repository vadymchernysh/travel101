# QR-код на сайт GitHub Pages: python napoli/tools/make-qr.py
import qrcode, pathlib
URL = "https://vadymchernysh.github.io/travel101/napoli/"
qr = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, box_size=12, border=4)
qr.add_data(URL)
qr.make(fit=True)
qr.make_image(fill_color="#0d3b66", back_color="white").save(pathlib.Path(__file__).resolve().parent.parent / "qr.png")
print("qr.png ->", URL)
