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


def png(w, h, rgb):
    """A plain-colour PNG (floor and model textures for the twin fixture)."""
    import struct
    import zlib

    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)

    raw = b"".join(b"\0" + bytes(rgb) * w for _ in range(h))
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b""))


# A small home where the demo's entities are (x 1100..1800, y 400..1600), for the twin view:
# textured and coloured floors, coloured walls with a door and a window, textured and plain models.
TWIN_XML = (
    "<?xml version='1.0'?><home version='7400' wallHeight='250.0'>"
    "<environment groundColor='00A8A8A8'/>"
    "<camera attribute='topCamera' x='1450' y='2600' z='1400' yaw='0' pitch='0.7'/>"
    "<room id='r1' name='Salon'><texture attribute='floorTexture' width='100' height='100' image='tex/floor'/>"
    "<point x='1100' y='1000'/><point x='1800' y='1000'/><point x='1800' y='1600'/><point x='1100' y='1600'/></room>"
    "<room id='r2' name='Sypialnia' floorColor='FF8899AA'>"
    "<point x='1100' y='400'/><point x='1800' y='400'/><point x='1800' y='1000'/><point x='1100' y='1000'/></room>"
    + "".join(
        f"<wall id='w{i}' {'wallAtStart=\'w\' ' if i > 1 else ''}wallAtEnd='w' xStart='{a}' yStart='{b}' xEnd='{c}' yEnd='{d}'"
        f" height='250' thickness='10' leftSideColor='FFE6DDCF' rightSideColor='FFB0C4DE'/>"
        for i, (a, b, c, d) in enumerate([(1100, 400, 1800, 400), (1800, 400, 1800, 1600), (1800, 1600, 1100, 1600),
                                          (1100, 1600, 1100, 400), (1100, 1000, 1800, 1000)], 1))
    + "<doorOrWindow name='Drzwi' catalogId='eTeks#door' model='1' x='1450' y='1000' width='90' depth='10' height='210'/>"
    "<doorOrWindow name='Okno' model='1' x='1450' y='400' elevation='90' width='120' depth='10' height='120'/>"
    "<pieceOfFurniture name='Sofa' model='3/sofa.obj' x='1400' y='1450' width='200' depth='90' height='80'>"
    "<material name='fabric' color='FFCC5500'/></pieceOfFurniture>"
    "<pieceOfFurniture name='Komoda' model='3/sofa.obj' x='1650' y='1150' width='120' depth='50' height='90' color='FF33AA33'/>"
    "<pieceOfFurniture name='Stół' model='1' x='1300' y='1200' width='120' depth='80' height='75' modelMirrored='true'/>"
    "<light name='Lampa' model='2/m.dae' x='1500' y='700' elevation='200' width='40' depth='40' height='20' power='0.5'>"
    "<lightSource x='0.5' y='0.5' z='0.5' color='00FFFFFF' diameter='0.2'/></light>"
    "</home>"
)

# Two materials, one textured (map_Kd next to the model), one plain.
SOFA_OBJ = "mtllib sofa.mtl\n" + L_OBJ.replace("f 1 2 3 4 5 6", "usemtl fabric\nf 1 2 3 4 5 6").replace(
    "f 7 8 9 10 11 12", "usemtl wood\nf 7 8 9 10 11 12") + "\n"
SOFA_MTL = "newmtl fabric\nKd 0.8 0.8 0.8\nmap_Kd fabric.png\n\nnewmtl wood\nKd 0.5 0.3 0.1\n"

entry = sys.argv[2] if len(sys.argv) > 2 else "Home.xml"
mode = sys.argv[3] if len(sys.argv) > 3 else ""
with zipfile.ZipFile(sys.argv[1], "w", compression=zipfile.ZIP_DEFLATED) as z:
    z.writestr(entry, {"models": MODELS_XML, "twin": TWIN_XML}.get(mode, XML))
    if mode in ("models", "twin"):
        z.writestr("1", L_OBJ)
        z.writestr("2/m.dae", DAE)
    if mode == "twin":
        z.writestr("tex/floor", png(4, 4, (150, 110, 70)))
        z.writestr("3/sofa.obj", SOFA_OBJ)
        z.writestr("3/sofa.mtl", SOFA_MTL)
        z.writestr("3/fabric.png", png(2, 2, (200, 200, 220)))
