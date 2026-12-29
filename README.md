# Design to CorelDRAW

Turn an SVG into a CorelDRAW macro (.bas) that rebuilds the design with **text you can still edit**.

Designs made in web and AI tools often need client corrections in CorelDRAW. This tool writes a macro that draws the layout again as real CorelDRAW objects. Wrapped text comes in as one paragraph text box, not a separate object for every line.

> **Status: 0.1, early version.** The sample flyer has been tested in CorelDRAW 2021. Other versions have not been tested yet. If you try one, please open an issue with your version number and what happened.

## Use it

1. Download this project and double click `index.html`. Nothing to install, and it works offline.
2. Add an SVG, check the preview and download the macro.
3. In CorelDRAW for Windows, press **Alt+F11** and choose **File > Import File**.
4. Open the **DesignToCorel** module, click inside **Sub BuildDesign** and press **F5**.

The design opens as a new document. CorelDRAW needs VBA installed. Macros are code, so only run ones you made or trust.

Try `examples/sample-flyer.bas` first.

## What comes through

| In the design | In CorelDRAW |
| --- | --- |
| Text, including wrapped lines | Paragraph text with font, size, weight, alignment and line spacing |
| Rectangles, circles, lines, paths | Editable shapes and curves |
| Colours and transparency | Fills and outlines in RGB, or CMYK if you tick the box |
| ₦, curly quotes and accents | Kept |
| Two colour linear gradients | Fountain fills. Check the direction |
| Pictures | Grey placeholder boxes. Import the picture yourself |
| Clipping masks, shadows, text on a curve, letter spacing | Not supported yet. The page tells you when it finds them |

Keep text as text when you export the SVG. If it was turned into outlines, it cannot become editable again. Install the fonts you used before running the macro.

## Command line

Needs Node.js 18 or newer.

```
node bin/cli.js design.svg output.bas --width 210mm --cmyk --reflow
```

`--reflow` joins wrapped lines so a paragraph flows again when you edit it.

## JSON layouts

You can also describe a layout in JSON, which is easy for AI tools to write. Positions start at the top left. Text sizes are in points.

```json
{
  "page": { "width": 90, "height": 55, "unit": "mm" },
  "items": [
    { "type": "rect", "x": 0, "y": 0, "w": 90, "h": 55, "fill": { "cmyk": [90, 50, 70, 45] } },
    { "type": "text", "x": 8, "y": 24, "w": 74, "h": 9, "text": "Ada Example", "font": "Arial", "size": 18, "weight": 700, "color": "#FFFFFF" }
  ]
}
```

Item types: `text`, `rect`, `ellipse`, `line` (`x1 y1 x2 y2`), `path` (`d`) and `image`.
Optional: `stroke`, `strokeWidth`, `radius`, `opacity`, `align`, `italic`, `lineHeight`, `rotate` (text only), `name`.

## Contributing

Bug reports with a small SVG that shows the problem are the most useful. The converter is `src/design-to-coreldraw.js`, and the page is `web/template.html`. After a change, run `npm run build` and `npm test`.

## Credits

Made by James Paul from [Top Notch Creator](https://www.topnotchcreator.com), built with help from Claude.

## Licence

MIT. CorelDRAW is a trademark of Corel Corporation. This project is not affiliated with or endorsed by Corel.
