# One entrypoint: copy pdf/ into the static catalog.
.PHONY: all clean

all:
	python3 scripts/build.py

clean:
	rm -rf public
