import json
import os
import sys
import zipfile
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "tools"))
import sh3d_to_plan as conv  # noqa: E402


def make_sh3d(tmp_path, body):
    xml = f"<?xml version='1.0'?><home version='7400' wallHeight='250.0'>{body}</home>"
    path = tmp_path / "test.sh3d"
    with zipfile.ZipFile(path, "w") as z:
        z.writestr("Home.xml", xml)
    return path


ROOMS = (
    "<room id='room-a'><point x='0' y='0'/><point x='100' y='0'/>"
    "<point x='100' y='100'/><point x='0' y='100'/></room>"
    "<room id='room-b'><point x='100' y='0'/><point x='200' y='0'/>"
    "<point x='200' y='100'/><point x='100' y='100'/></room>"
)


def test_centroid_square():
    assert conv.polygon_centroid([(0, 0), (10, 0), (10, 10), (0, 10)]) == pytest.approx((5, 5))


def test_centroid_l_shape():
    pts = [(0, 0), (20, 0), (20, 10), (10, 10), (10, 20), (0, 20)]
    cx, cy = conv.polygon_centroid(pts)
    assert cx == pytest.approx(8.333, abs=0.01)
    assert cy == pytest.approx(8.333, abs=0.01)


def test_extract_rooms_names(tmp_path):
    root = conv.read_home_xml(make_sh3d(tmp_path, ROOMS))
    plan = conv.extract_plan(root, {"1": "Salon", "room-b": "Kuchnia"})
    rooms = plan["rooms"]
    assert [r["name"] for r in rooms] == ["Salon", "Kuchnia"]
    assert [r["index"] for r in rooms] == [1, 2]
    assert rooms[0]["points"][1] == [100.0, 0.0]
    assert rooms[0]["center"] == [50.0, 50.0]


def test_extract_walls_openings_furniture(tmp_path):
    body = ROOMS + (
        "<wall id='w1' xStart='0' yStart='0' xEnd='100' yEnd='0' height='250' thickness='10' arcExtent='0.5'/>"
        "<wall id='w2' xStart='0' yStart='0' xEnd='0' yEnd='100' thickness='10'/>"
        "<doorOrWindow name='Okno balkonowe' x='50' y='0' width='80' depth='8' angle='1.5'/>"
        "<doorOrWindow name='Drzwi' catalogId='eTeks#door' x='0' y='50' width='80' depth='8'/>"
        "<pieceOfFurniture name='Łóżko' x='30' y='30' width='140' depth='200'/>"
        "<pieceOfFurniture name='Ukryty' x='30' y='30' width='1' depth='1' visible='false'/>"
    )
    plan = conv.extract_plan(conv.read_home_xml(make_sh3d(tmp_path, body)), {})
    assert plan["walls"][0]["arc"] == 0.5
    assert plan["walls"][1]["arc"] is None
    assert plan["walls"][1]["height"] == 250.0  # falls back to home wallHeight
    assert [o["kind"] for o in plan["openings"]] == ["window", "door"]
    assert plan["openings"][0]["angle"] == 1.5
    assert [f["name"] for f in plan["furniture"]] == ["Łóżko"]
    assert plan["furniture"][0]["angle"] == 0
    assert plan["version"] == 1 and plan["unit"] == "cm" and plan["wallHeight"] == 250.0


def test_bounds_include_wall_thickness(tmp_path):
    body = "<wall id='w1' xStart='0' yStart='0' xEnd='100' yEnd='0' thickness='10'/>"
    plan = conv.extract_plan(conv.read_home_xml(make_sh3d(tmp_path, body)), {})
    assert plan["bounds"]["minY"] == -5
    assert plan["bounds"]["maxX"] == 105


def test_cli_writes_json_and_preview(tmp_path):
    src = make_sh3d(tmp_path, ROOMS)
    out = tmp_path / "plan.json"
    preview = tmp_path / "preview.svg"
    assert conv.main([str(src), "-o", str(out), "--preview", str(preview)]) == 0
    data = json.loads(out.read_text(encoding="utf-8"))
    assert data["version"] == 1
    svg = preview.read_text(encoding="utf-8")
    assert "<svg" in svg and ">1<" in svg


@pytest.mark.skipif(not os.environ.get("SH3D_MODEL"), reason="SH3D_MODEL not set")
def test_real_model():
    plan = conv.extract_plan(conv.read_home_xml(os.environ["SH3D_MODEL"]), {})
    assert len(plan["rooms"]) == 8
    assert len(plan["walls"]) == 29
    assert len(plan["openings"]) == 10


def test_speaker_guard_blueprint_is_valid_yaml():
    import pathlib
    import yaml

    class Loader(yaml.SafeLoader):
        pass

    Loader.add_constructor('!input', lambda loader, node: ('input', loader.construct_scalar(node)))
    path = pathlib.Path(__file__).resolve().parents[1] / 'blueprints/automation/speaker_guard.yaml'
    bp = yaml.load(path.read_text(encoding='utf-8'), Loader=Loader)
    assert bp['blueprint']['domain'] == 'automation'
    assert set(bp['blueprint']['input']) == {'speaker', 'lock', 'mute'}
    assert bp['condition'][0]['entity_id'] == ('input', 'lock')
    assert bp['action'][0]['service'] == 'media_player.media_stop'
