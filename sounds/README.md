# Notification sounds

The game plays these files. **You can replace any of them.**

| File           | When it plays                                        |
|----------------|------------------------------------------------------|
| `bells.wav`    | Half of the scene's time is gone (50%)               |
| `hurry.wav`    | Only 10% of the scene's time is left (hurry up!)     |
| `level-up.wav` | The STOP button is pressed in time ("level cleared") |
| `Chant de Noël - L'as-tu vu.mp3` | December 1–25 only: right after Santa's sleigh flies past the breakfast window (stops when the scene ends) |

The Christmas song is the one long file. It streams through an `<audio>` element instead of being decoded into memory. To use another song, put it here and change `SANTA.MUSIC` in `src/config.js` (URL-encode spaces and accents, for example `%20`, or use a plain file name). The short-sound tips below don't apply to it.

## Replacing a sound

- **Easiest:** put your own file here with the **same name** (for example a new `bells.wav`), then reload the page.
- **Different name or format:** copy the file here and change its path in `src/config.js`, under `SOUND.FILES`:

  ```js
  FILES: {
    bells:   'sounds/bells.wav',
    hurry:   'sounds/hurry.wav',
    levelUp: 'sounds/level-up.wav'
  }
  ```

Tips for the old Android 4.4 tablet or phone:

- Use **WAV** or **MP3**. Avoid OGG, OPUS and M4A.
- Keep sounds **short** (under 2 seconds) and small (under ~200 KB).
- Sounds work both from a web server and when `index.html` is opened directly from disk.
- If a file is missing or can't be decoded, the game keeps working silently.
- Sound can be switched off on the OPTIONS screen (SOUND ON/OFF), and the volume is `SOUND.VOLUME` in `src/config.js`.
- To try your sounds, open `tools/sound-preview.html`.

## Restoring the defaults

```
python3 tools/make-sounds.py
```

This rewrites the three default files.
