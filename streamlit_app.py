"""Streamlit Community Cloud root entrypoint for AMT Reviewer Master Database & Sync Hub."""

from pathlib import Path
import runpy

runpy.run_path(str(Path(__file__).resolve().parent / "hub" / "app.py"), run_name="__main__")
