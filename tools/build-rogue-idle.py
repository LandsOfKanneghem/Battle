# Compatibility entry point: idle and attack boundary frames are assembled together.
from pathlib import Path
import runpy
runpy.run_path(str(Path(__file__).with_name('build-rogue-attack.py')), run_name='__main__')
