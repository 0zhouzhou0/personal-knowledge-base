# One entrypoint: install the pinned Typst, download fonts, compile notes.
.PHONY: all clean

all:
	python3 scripts/build.py

clean:
	rm -rf public
