# Every frame as code: a shader film instead of Blender?

26 December 2026. Two questions: could the film pipeline draw its 3D scenes the way [this video](https://www.youtube.com/watch?v=lVBzG0PYHow) does, and would the [Blood](https://blood-lang.org/) language make that better?

**Answer: no to both as a replacement for Blender. The method is worth keeping in mind as a second look for symbolic shots without people.**

## What the method is

The video's free skill, [film-director](https://github.com/nocodehack/film-director) (Apache 2.0), has no 3D models. The language model writes a formula for the distance to every surface, and a program on the graphics card (a WebGL shader in Chrome) follows light rays through those formulas. Two small files describe a film: how things look, and what moves when. The skill's own advice for characters is a simple design without fingers or a mouth.

## What was tried on this laptop (RTX 4050, 1920 x 1080)

| | Seconds a frame |
|---|---|
| The skill's sample film, 48 samples | 6.4 to 7.3 |
| Our "man alone on a chair", written as formulas, 96 samples | 2.2 to 2.4 |
| The same scene in Blender, `standard` | 4.6 |

The man took two rounds of writing. It is a small trial, not the best the method can do. He reads as a puppet: a mask for a face, sausage fingers, creases that are noise and not folds. Mist, floor and light came out acceptable at once.

## Compared

| | Blender engine | Every frame as code |
|---|---|---|
| Lifelike people and clothes | yes, 16 people, solved cloth | no |
| Real objects (tills, trucks, engines) | found online as models | each one written by hand as formulas |
| Stylised worlds, fog, glow, small characters | possible, heavier | its strength |
| Work for each new scene | a description of some twenty lines | hundreds of lines of new formulas, several rounds of looking |
| Set-up time | up to a minute or two (models, clothes) | about a second |

## Blood

Blood is a new general programming language (first public in December 2026, version 0.0.23, MIT). It was read about, not installed or run.

- **It would draw the same picture.** Its [`shader` package](https://github.com/anomalyco/blood/blob/HEAD/pkg/shader/README.md) takes shaders written in WGSL, the web's own shader language, and hands them to the graphics card. The formulas stay the same formulas.
- **It couldn't be faster in a way that matters.** In our test everything outside the graphics card took about 0.02 of 2.3 seconds a frame, less than 1 %. That is the only part a faster language can shorten.
- **Its package is too small for this.** It stops every pixel after 256 loop steps in total. The film's camera ray alone may take 220, before shadows and bounced light.
- **It isn't ready.** Its makers call it early pre-alpha and not for production; Windows support is [experimental](https://github.com/anomalyco/blood/blob/HEAD/docs/windows-bootstrap.md) and needs Clang and the Visual Studio build tools.

Blood's published speed records are for searching text, JSON, compression and image decoding, not for 3D pictures.
