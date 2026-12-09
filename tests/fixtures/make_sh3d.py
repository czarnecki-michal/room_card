"""Write a small .sh3d test fixture (deflate ZIP with Home.xml) to argv[1]."""
import sys
import zipfile

XML = (
    "<?xml version='1.0'?><home version='7400' wallHeight='250.0'>"
    "<room id='room-a'><point x='0' y='0'/><point x='100' y='0'/>"
    "<point x='100' y='100'/><point x='0' y='100'/></room>"
    "<room id='room-b' name='B &amp; C'><point x='100' y='0'/><point x='200' y='0'/>"
    "<point x='200' y='100'/><point x='100' y='100'/></room>"
    "<wall id='w1' xStart='0' yStart='0' xEnd='100' yEnd='0' height='250' thickness='10' arcExtent='0.5'/>"
    "<wall id='w2' xStart='0' yStart='0' xEnd='0' yEnd='100' thickness='10'/>"
    "<doorOrWindow name='Okno balkonowe' x='50' y='0' width='80' depth='8' angle='1.5'/>"
    "<doorOrWindow name=\"Drzwi\" catalogId='eTeks#door' x='0' y='50' width='80' depth='8'/>"
    "<pieceOfFurniture name='Łóżko' x='30' y='30' width='140' depth='200'/>"
    "<pieceOfFurniture name='Ukryty' x='30' y='30' width='1' depth='1' visible='false'/>"
    "</home>"
)

entry = sys.argv[2] if len(sys.argv) > 2 else "Home.xml"
with zipfile.ZipFile(sys.argv[1], "w", compression=zipfile.ZIP_DEFLATED) as z:
    z.writestr(entry, XML)
