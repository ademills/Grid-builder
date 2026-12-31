# Grid Shapes · style guide

Design a bold silhouette that can share a grid with a circle or a quarter arc. The subject should read at thumbnail size. A single unexpected angle or cut can give it character.

Open [the catalogue](catalogue.html) to compare 26 themed collections of 20 shapes, 80 Geometric Cells and 10 Geometric collections of 15 shapes. Use the 4×4 preview to judge motifs together. Shuffle tests different neighbours. Preview backgrounds stay outside the artwork.

## Geometric cells

Use the square as a construction grid. Place centres and endpoints at 0, 125, 250, 375 or 500 on each axis. Start with one primary form and, if needed, add one contrasting move such as a dot, a split or a second half. Use circles, quarter arcs, bars, steps and triangles. Themed subjects can follow the same rule. A dome and three bars suggest sunrise. A semicircle and a triangle can suggest a face.

Let broad edges and arcs run flush to the square. For isolated dots keep the inset that establishes their rhythm, as in Axis and Dot Matrix. Preserve that spacing when loading the viewBox. Leave empty space transparent so the generator controls the tile colour.

## Synthwave

Use the same flat geometric vocabulary for sunsets, stepped skylines, mountains and electronic equipment. Suggest distance with changes of width and angle. Cut horizontal openings directly into the sun. Keep the road, sky and horizon in separate areas. Use a few solid colours and test the result in single ink.

## Geometric family

The ten sets in `Geometric/NN Collection/1x1/` share the 500-unit square. Use 125-unit quarters and 62.5-unit eighths to establish major joins. Keep space around floating marks where it matters to their proportions.

- Architectural Geometry and Negative Space use the edges as walls. Preserve open doorways and channels.
- Circle Studies, Geometric Rhythm and Quadrants use tangency, repetition and shared centrelines. Check the silhouette after a quarter turn to avoid redundant variants.
- Modular Connections uses 125-unit and 250-unit bands. The centred single lane meets an edge from 187.5 to 312.5. Paired lanes occupy 62.5–187.5 and 312.5–437.5. Match the end positions as well as the widths. Diagonal crossings run into corners.
- Bauhaus Compositions and Geometric Symbols combine a few distinct regions. Keep the geometry readable in one ink.
- Geometric Landscapes and Geometric Faces use proportions and alignment to suggest a subject. Omit contour lines and shading.

In the catalogue, choose **New Geometric** and **4×4 preview** to mix the ten sets. A single 15-piece collection repeats one tile in the sixteenth preview slot. The library stores each design once.

## Clean intersections

Trace the perimeter of each solid mass once. For a cut that opens onto an edge, follow the notch as part of the outline. Reserve inner contours for fully enclosed holes. For example, the monstera and palm leaf each use one continuous contour. Avoid crossing subpaths within a compound fill. Separate adjacent colour regions along a shared boundary or leave an unmistakable gap. No two foreground paths may occupy the same area. When adding an accent, cut the matching hole out of the larger region first. Check pairs of filled regions for positive intersection area. A shared edge or vertex is valid.

Check at 36 px in single ink. If a detail breaks into specks or a pattern needs close inspection, remove a repeat or widen the gap. For optical motifs start with three or four bands or a 4×4 field. Keep one visual idea per cell.

## Build the silhouette

1. Pick the feature that identifies the subject. A swallow needs a forked tail. A wave needs a curling crest. A tulip needs a split crown.
2. Block out the big masses first. Use straight segments, circles, ellipses and deliberate curves. Keep corners sharp where the direction changes. Let a curve run uninterrupted when the subject needs motion.
3. Add one distinctive accent. The Spurs chilli uses a star-shaped cap and a sawtooth cut. The flying swallow echoes that rhythm with one angular slash through the wing. Avoid feathers, hatching and small decorative marks.
4. Test the result in one colour. Preserve defining gaps as transparent holes. If adjacent faces merge, the outer contour should still make sense. Dimensional forms and optical illusions can rely on contrast between faces.

## Compose for the generator

Use these three approved visual references when deciding how far to simplify an illustrative shape.

| Reference | Keep | Avoid |
| --- | --- | --- |
| [Tulip](11%20Botanical/1x1/12%20Tulip.svg) | Three uneven points, a tapering stem and two broad blade leaves | Individual petals and veins |
| [Angular Wave](13%20Elements%20%26%20Weather/1x1/06%20Angular%20Wave.svg) | A hooked crest, flat base and lightning-shaped gap | Foam, spray and parallel contour lines |
| [Flying Swallow](25%20Traditional%20Tattoo/1x1/01%20Flying%20Swallow.svg) | A long swept wing, forked tail and one sharp wing cut | Feather rows, outlines and facial detail |

Give an illustrative shape a recognisable gesture before adding detail. Tilt the deck of a skateboard, offset the peak of a cloud or break the upper line of an eyelid. Use a small cut to reinforce that gesture. Check the silhouette with all foreground regions filled alike. Preserve regular geometry for stars, mechanical parts and other subjects where symmetry carries the meaning.

- Draw one complete, uncropped motif in its natural orientation. Centre its visible bounds and fit the longer dimension to the square. A narrow subject keeps its natural proportions.
- Let tips, flat bases and other meaningful edges reach the tile boundary. Avoid baking in a decorative margin. Keep the entire silhouette inside the viewBox.
- Leave the canvas transparent, including internal holes. The generator supplies background, scale, translation, cropping, repetition, reflection and rotation.
- Do not store inset, edge-touching and close-cropped copies. Test those three placements using the same asset. The inset version should read as a symbol, the edge version should feel anchored and the crop should leave an interesting shape.

## Colour and construction

Use one to three flat foreground paths. The colours below are preview fills and can be reassigned independently. Each path must occupy its own area. Reversing the drawing order should preserve the design.

| Region | Preview fill | Purpose |
| --- | --- | --- |
| 1 | `#171525` | Main silhouette or first face |
| 2 | `#F24856` | Secondary mass, accent or second face |
| 3 | `#009D91` | Optional third face or structural detail |

Combine pieces that should recolour together into one compound path. Each path needs an explicit fill. Use `fill-rule="evenodd"` for holes. Overlapping contours in the same path cancel where they intersect. Unite them first when a solid join is intended. Never use a white patch to simulate a hole.

Use filled shapes for visible linework. Use solid opaque fills only. No gradients, strokes, hairlines, opacity effects, textures, masks, filters, linked images, live fonts or external dependencies. Bake transforms into the path coordinates. Use absolute M, L, Q, C and Z commands, close each contour and keep the number of points economical.

## File contract

Save under `Grid Shapes/NN Collection/1x1/NN Shape Name.svg`. The app derives the asset identifier from the folder, size and filename. Keep existing paths stable. The title describes the motif. The Shapes group contains the artwork. No Background group or tile rectangle is needed.

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 500">
  <title>Diamond</title>
  <g id="Shapes">
    <path fill="#171525" fill-rule="evenodd" d="M250 0L500 250 250 500 0 250Z"/>
  </g>
</svg>
```

## Review before adding a shape

- Check at 32 px, 96 px and poster scale on light and saturated backgrounds. Invert the ink on dark backgrounds.
- Try a single fill, then a contrasting palette. Look for tiny islands, accidental holes, hidden faces and gaps at joins.
- Use bold bands and open gaps. Aim for 40–50 units on the 500-unit grid for sustained linework. A pointed tip may taper, but long slivers should be removed.
- Compare with neighbouring assets. Keep variants when the construction changes, such as a curved wave versus an angular wave. Leave simple scale and orientation changes to the generator.
- For the future shape engine, preserve ordered foreground regions and the fill rule. Divide both coordinates by 500 for normalised geometry. Apply one uniform scale to both axes unless intentional distortion is part of the composition.
