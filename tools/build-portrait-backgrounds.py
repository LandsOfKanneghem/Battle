"""Export all approved navy-background portraits; requires Pillow.

Run from anywhere: python tools/build-portrait-backgrounds.py
"""
from portrait_art import build_all

if __name__ == '__main__':
    print(f'Exported {build_all()} portraits with navy gradient backgrounds.')
