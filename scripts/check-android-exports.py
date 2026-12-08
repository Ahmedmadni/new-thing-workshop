"""Validate bytes written by the Android system document picker; no third-party modules."""
import sys
import base64
import hashlib
import io
import json
import pathlib
import subprocess
import zipfile
import xml.etree.ElementTree as ET

def adb(*args):
    return subprocess.check_output(["adb", *args])
# The smoke emulator is freshly created. Only synthetic fixtures are exported.
paths = adb("shell", "find", "/sdcard/Download", "-maxdepth", "1", "-type", "f").decode().splitlines()
names = {pathlib.PurePosixPath(p).name: p.strip() for p in paths}
def one(prefix, suffix):
    matches = [p for n,p in names.items() if n.startswith(prefix) and (n.endswith(suffix) or (suffix in ('.jardbackup', '.jardvault') and n.endswith(suffix+'.json')))]
    assert len(matches) == 1, (prefix,suffix,names)
    return adb("exec-out","cat",matches[0])

NS = {"s":"http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
def sheet_rows(data, name):
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        book = ET.fromstring(z.read("xl/workbook.xml"))
        sheets = book.findall("s:sheets/s:sheet",NS)
        index = next(i for i,s in enumerate(sheets,1) if s.attrib["name"]==name)
        strings=[]
        if "xl/sharedStrings.xml" in z.namelist():
            strings=["".join(e.itertext()) for e in ET.fromstring(z.read("xl/sharedStrings.xml")).findall("s:si",NS)]
        rows=[]
        for row in ET.fromstring(z.read(f"xl/worksheets/sheet{index}.xml")).findall("s:sheetData/s:row",NS):
            vals={}
            for cell in row.findall("s:c",NS):
                col="".join(c for c in cell.attrib["r"] if c.isalpha())
                v=cell.findtext("s:v",default="",namespaces=NS)
                if cell.attrib.get("t")=="s": v=strings[int(v)]
                elif cell.attrib.get("t")=="inlineStr": v="".join(cell.find("s:is",NS).itertext())
                vals[col]=v
            rows.append(vals)
        assert len(rows)>=2
        return [{header:row.get(col,"") for col,header in rows[0].items()} for row in rows[1:]]

require_media="--require-media" in sys.argv
media={}
jard=one("jard-field-", ".jard")
with zipfile.ZipFile(io.BytesIO(jard)) as z:
    manifest=json.loads(z.read("manifest.json"))
    for name,digest in manifest["checksums"].items():
        assert hashlib.sha256(z.read(name)).hexdigest()==digest,name
    counts=json.loads(z.read("counts.json"))
    assert len(counts)==1 and counts[0]["qty"]==7
    assert counts[0]["item"]["barcodes"]==["001234"]
    assert json.loads(z.read("session.json"))["status"]=="delivered"
    assert not any(k in counts[0]["item"] for k in ("bookQty","unitCost"))
    inventory=sheet_rows(z.read("field-results.xlsx"),"Inventory")[0]
    assert inventory["physicalQty"]=="7"
    if require_media:
        for kind,folder in (("photos","photos"),("audio","voice-notes")):
            entries=json.loads(z.read(folder+"/index.json"))
            assert len(entries)==1 and entries[0]["countId"]==counts[0]["id"]
            content=z.read(entries[0]["path"])
            assert len(content)>12 and entries[0]["path"] in manifest["checksums"]
            if kind=="photos": assert content.startswith(b"\xff\xd8\xff")
            else: assert content.startswith((b"\x1a\x45\xdf\xa3",b"OggS")) or content[4:8]==b"ftyp"
            media[kind]=(entries[0]["id"],content)
        assert inventory["photoCount"]=="1" and inventory["audioCount"]=="1"
field=sheet_rows(one("jard-field-", ".xlsx"),"Inventory")[0]
assert field["physicalQty"]=="7" and field["barcode"]=="001234"
assert "bookQty" not in field and "unitCost" not in field
recon=sheet_rows(one("jard-reconciliation-", ".xlsx"),"Reconciliation")[0]
assert float(recon["physical"])==7 and float(recon["bookQty"])==10
assert float(recon["diff"])==-3 and float(recon["differenceValue"])==-15
assert recon["currency"]=="SAR"
def envelope(data,kind):
    e=json.loads(data)
    assert e["kind"]==kind and e["version"]==1
    assert hashlib.sha256(e["payload"].encode()).hexdigest()==e["sha256"]
    return json.loads(e["payload"])
backup=envelope(one("jard-field-", ".jardbackup"),"jard-field-backup")
assert len(backup["companies"])==1 and len(backup["sessions"])==1 and len(backup["counts"])==1
assert backup["counts"][0]["qty"]==7 and len(backup["exports"])>=2
assert "snapshots" not in backup and "matches" not in backup
if require_media:
    for kind in ("photos","audio"):
        assert len(backup[kind])==1 and backup[kind][0]["countId"]==backup["counts"][0]["id"]
        assert backup[kind][0]["id"]==media[kind][0]
        assert base64.b64decode(backup[kind][0]["data"],validate=True)==media[kind][1]
    print("JARD_MEDIA_EXPORT_PASS: captured photo and recorded audio byte-identical in package and field backup")
vault_bytes=one("jard-vault-", ".jardvault")
vault=envelope(vault_bytes,"jard-vault-backup")
assert set(vault)=={"salt","iv","bytes"} and len(base64.b64decode(vault["salt"]))==16
assert len(base64.b64decode(vault["iv"]))==12 and len(base64.b64decode(vault["bytes"]))>16
assert b"JARD Smoke Reconciliation" not in vault_bytes
print("JARD_NATIVE_EXPORT_PASS: 5 real saved files, package hashes, inventory 7, book 10, difference -3 / -15 SAR, field backup and encrypted vault envelope")
