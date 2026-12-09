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

# An L-shaped OBJ (seen from above): a 2x2 block with one quarter missing, 1 high.
L_OBJ = "\n".join(
    [f"v {x} {y} {z}" for y in (0, 1) for (x, z) in ((0, 0), (2, 0), (2, 1), (1, 1), (1, 2), (0, 2))]
    + ["f 1 2 3 4 5 6", "f 7 8 9 10 11 12"]
    + [f"f {i} {i % 6 + 1} {i % 6 + 7} {i + 6}" for i in range(1, 7)]
)

# A Collada triangle prism in a Z_UP file with a node matrix moving it.
DAE = """<?xml version="1.0"?><COLLADA xmlns="http://www.collada.org/2005/11/COLLADASchema" version="1.4.1">
<asset><up_axis>Z_UP</up_axis></asset>
<library_geometries><geometry id="g"><mesh>
<source id="p"><float_array id="pa" count="18">0 0 0 4 0 0 0 4 0 0 0 1 4 0 1 0 4 1</float_array>
<technique_common><accessor source="#pa" count="6" stride="3"/></technique_common></source>
<vertices id="v"><input semantic="POSITION" source="#p"/></vertices>
<triangles count="2"><input semantic="VERTEX" source="#v" offset="0"/><p>0 1 2 3 4 5</p></triangles>
</mesh></geometry></library_geometries>
<library_visual_scenes><visual_scene id="s"><node><matrix>1 0 0 10 0 1 0 0 0 0 1 0 0 0 0 1</matrix>
<instance_geometry url="#g"/></node></visual_scene></library_visual_scenes>
<scene><instance_visual_scene url="#s"/></scene></COLLADA>"""

MODELS_XML = XML.replace(
    "</home>",
    "<pieceOfFurniture name='Narożnik' model='1' x='300' y='50' width='200' depth='200' height='80'/>"
    "<light name='Lampa' model='2/m.dae' x='300' y='300' width='40' depth='40' height='20'/>"
    "<pieceOfFurniture name='Bez modelu' model='9' x='0' y='300' width='50' depth='50'/>"
    "</home>",
)

entry = sys.argv[2] if len(sys.argv) > 2 else "Home.xml"
models = len(sys.argv) > 3 and sys.argv[3] == "models"
with zipfile.ZipFile(sys.argv[1], "w", compression=zipfile.ZIP_DEFLATED) as z:
    z.writestr(entry, MODELS_XML if models else XML)
    if models:
        z.writestr("1", L_OBJ)
        z.writestr("2/m.dae", DAE)
