# Exporting photographs from Lightroom for the web

This guide covers exporting photographs from Lightroom or Lightroom Classic for use on this website.
The aim is to keep the colour, detail and sharpness of the work without publishing camera-resolution
or oversized files to the web.

## Recommended preset

Save an Export Preset named `dgs-folio — Web` in Lightroom Classic, with the following
settings.

### Export Location

- `Export To`: the `gallery/` or `images/` folder of the project, Collection, Essay or Journal
  bundle.
- `Put in Subfolder`: off, unless one export needs a new asset directory.
- `Existing Files`: `Ask what to do` is recommended, to avoid overwriting a published photograph by
  accident.

### File Naming

- Use lowercase English letters, numbers and hyphens, such as `afternoon-window-01.jpg`.
- Do not use spaces, Chinese punctuation, `#`, `?` or brackets.
- Number the photographs of one set with leading zeros, `01`, `02`, `03`, so that sorting by
  filename is stable.
- Use the lowercase file extension `.jpg`.

### File Settings

| Option | Recommended value |
| --- | --- |
| Image Format | `JPEG` |
| HDR Output | Off |
| Quality | `82`; adjust between `80–85` |
| Color Space | `sRGB` |
| Limit File Size To | Off |

JPEG is still the most suitable general format for the website's source files. Do not export AVIF or
JPEG XL from Lightroom as the only source file; Adobe also notes that support for these newer
formats is still limited across applications and platforms. The site can later generate browser
versions such as WebP or AVIF from the JPEG source during the build.

`sRGB` lowers the chance of visible colour shifts between browsers, phones and ordinary displays. Do
not export Adobe RGB or ProPhoto RGB for the web. Adobe also explicitly recommends sRGB for sharing
online.

Do not enable `Limit File Size To`. To reach a fixed number of bytes it compresses different
photographs by inconsistent amounts. It is more reliable to use one Quality value and check the few
photographs with complex detail after the export.

### Image Sizing

| Option | Recommended value |
| --- | --- |
| Resize to Fit | On, with `Long Edge` |
| Long Edge | `3200 pixels` |
| Don't Enlarge | On |
| Resolution | `72 ppi` or `96 ppi`; there is no real difference on a web page |

What a web page uses is the size in pixels, not the PPI. A long edge of `3200 px` covers the site's
large images, common Retina screens and moderate full-screen viewing, and is much smaller than a
full-size camera file.

Sizes by purpose:

- Ordinary Journal images: long edge `2400 px`.
- Collection, Project Gallery and main Essay images: long edge `3200 px`.
- The whole set of a Photoessay: long edge `3200 px`, exported in the order `cover.jpg`, `01.jpg`,
  `02.jpg`.
- Key photographs that really need larger full-screen viewing: long edge `4000 px` at most.
- Do not put unreduced camera files of 6000–10000 px into the website.

Keep `Don't Enlarge` on at all times, so that Lightroom does not enlarge scans or historical images
that were small to begin with.

Export each photograph in its own format, and do not crop it permanently in advance for a home page
card or a 5:4 grid. The site crops with containers where an interface needs uniform landscape
images. If the position of a photograph's subject needs special handling, set the composition
position separately in the page configuration or styles. Crop to 5:4 in Lightroom only when 5:4 is
the final composition of the work.

### Output Sharpening

| Option | Recommended value |
| --- | --- |
| Sharpen For | `Screen` |
| Amount | `Standard` |

Lightroom's Output Sharpening adds adaptive sharpening according to the output medium and size, on
top of the sharpening in the Develop module. Use `Screen / Standard` by default. Change it to `Low`
when:

- Develop already applies strong sharpening or texture enhancement.
- High ISO, film scanning or grain is an important part of the picture.
- Skin in a portrait looks too hard at Standard.

Do not use Matte Paper or Glossy Paper sharpening for the web.

### Metadata

- `Copyright Only` is recommended.
- Keep the author and copyright information.
- Remove GPS, detailed capture locations, face recognition, and camera information that need not be
  public.
- If the work depends on where it was photographed, state the place in the page text or
  configuration rather than relying on image EXIF.

### Watermarking

- Off by default.
- The website already provides authorship and context. A watermark written into the image harms how
  the work is shown, and cannot be removed later without loss.

### Post-Processing

- `After Export`: `Show in Finder`, which makes it easy to check the files and put them in the right
  bundle.
- There is no need to open Photoshop automatically.

## Matching settings in Lightroom (not Classic)

In Lightroom Desktop choose `Export > Custom Settings`:

- File Type: `JPG`
- Dimensions: `Custom`, long edge `3200 px`
- Quality: about `82%`
- Color Space: `sRGB`
- Output Sharpening: `Screen / Standard`
- Metadata: copyright information only
- Watermark: off

Lightroom Desktop may offer fewer options than Classic, but the principle is the same: sRGB, a
sensible size in pixels, a medium-to-high quality JPEG, screen sharpening, and minimal metadata.

## Checks after exporting

Check at least one landscape, one portrait and one photograph with complex detail from each batch.

1. Confirm in Finder that the long edge does not exceed the intended size.
2. Check the size of single files. Most photographs at `3200 px / Quality 82` should fall between a
   few hundred KB and about 1.5 MB. The exact size varies with detail such as grain, leaves and
   fabric.
3. Open the photographs in a browser and check shadow tones, banding in gradients, skin colour and
   sharpened edges.
4. Confirm that the filename order is right, and put the files in the matching content bundle.
5. Run the site build and confirm that no image is missing and no path is wrong.

Do not lower the quality visibly to reach some fixed file size. If one photograph is unusually
large, first confirm whether Resize was forgotten or a TIFF/PNG was exported, and only then consider
lowering the JPEG Quality from `82` to `78–80`.

## Recommended workflow for this website

1. Finish the editing and final composition in Lightroom.
2. Export JPEGs with the `dgs-folio — Web` preset.
3. Copy the photographs into the target bundle's `gallery/` or `images/` folder.
4. Reference the filenames in JSON, YAML frontmatter or the project configuration. A Journal entry
   without an explicit `images` loads the photographs in `images/` in alphabetical order of
   filename.
5. A Photoessay takes `cover.jpg` as its first photograph, and the other files in `images/` form the
   sequence in filename order. Use zero-padded numbers such as `01.jpg` and `02.jpg` for stable
   sorting.
6. Run `pnpm build`. The build generates WebP, deletes unreferenced images, and merges output images
   with identical content by SHA-256.
7. Check the page on desktop and on mobile. For a photoessay, also check switching between
   photographs and the scroll hint for long text.

## Adobe references

- [Lightroom Classic: exporting to disk, with File Settings, Image Sizing and Output
  Sharpening](https://helpx.adobe.com/lightroom-classic/desktop/export-photos/export-files-disk-or-cd.html)
- [Lightroom Classic: sRGB recommended for sharing on the
  web](https://helpx.adobe.com/lightroom-classic/desktop/workspace/color-management.html)
- [Lightroom Desktop: Custom Settings export
  options](https://helpx.adobe.com/lightroom/desktop/save-share-and-export/save-share-photos.html)
- [Lightroom Classic: saving and reusing an Export
  Preset](https://helpx.adobe.com/lightroom-classic/desktop/export-photos/export-presets-settings-plug-ins.html)
