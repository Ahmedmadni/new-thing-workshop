"""Verify actual Print Framework output from the disposable emulator."""
import pathlib
import subprocess
import tempfile
import re

def cmd(*args):
    return subprocess.check_output(args)
paths=cmd("adb","shell","find","/sdcard/Download","-maxdepth","1","-type","f").decode().splitlines()
for kind,session in (("Field","JARD Smoke Audit"),("Accounting","JARD Smoke Reconciliation")):
    files=[p.strip() for p in paths if pathlib.PurePosixPath(p.strip()).name==f"JARD-Smoke-{kind}.pdf"]
    assert len(files)==1,(kind,paths)
    data=cmd("adb","exec-out","cat",files[0])
    assert data.startswith(b"%PDF-"),kind
    with tempfile.TemporaryDirectory() as tmp:
        path=pathlib.Path(tmp)/"report.pdf"
        path.write_bytes(data)
        meta=cmd("pdfinfo",str(path)).decode()
        pages=int(re.search(r"^Pages:\s+(\d+)",meta,re.M).group(1))
        assert 0<pages<100,(kind,pages)
        size=re.search(r"^Page size:\s+([\d.]+) x ([\d.]+) pts",meta,re.M)
        assert size and float(size.group(1))>float(size.group(2)),(kind,meta)
        text=cmd("pdftotext","-layout",str(path),"-").decode()
        normalized=" ".join(text.split())
        assert session in normalized and "JARD Smoke Item" in normalized,(kind,normalized[:1200])
        assert re.search(r"(?<!\d)7(?!\d)",text),kind
        if kind=="Accounting":
            assert re.search(r"(?<!\d)10(?!\d)",text),kind
            assert re.search(r"(?<!\d)15(?:\.00)?(?!\d)",text),kind
        else:
            assert "JARD Smoke Reconciliation" not in normalized
        # Do not confuse a valid preview with a successfully generated, readable PDF.
        print(f"JARD_PDF_PASS {kind}: {pages} landscape pages, {len(data)} bytes, report text verified")
