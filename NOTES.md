# Visual assessment and expo checks

Reviewed the public main branch at 3dd15e8. The strongest part was already the cross-section model. It can fold the lip over the rider, test whether the head is submerged and play a baked fluid impact. Keeping that geometry shared between the board solver and renderer lets a hand enter the water where the player sees it.

| What stood out during play | Changes in this build |
|---|---|
| The flats looked almost mirror-smooth while the lip always shed spray in one direction. | Added four short directional gravity waves, finer wind-aligned surface slopes, foam drift, a wind-dependent pitching blend and a separate drag response for mist and drops. |
| The reef stayed sharply visible under the wave. The face lacked reflections of the island. | Increased absorption and refractive distortion, added reflected mountain color, and used the section's sky visibility to shade the board and body inside the tube. |
| Static lighting flattened the difference between the opening and the shaded wall. | Added three atmospheric panoramas, solar-angle presets and variable cloud cover. The reflection capture changes with the sky. |
| A camera-space cutout could detach the forearm from the shoulder. The legs twisted and the long board left the fins behind. | Reduced clipping, corrected the knee hinge, constrained the neck, added grip interpolation and load-sensitive toe deformation, and scaled the fins and deck together. |
| The boat crews were hard to distinguish and both islands used distant cards for the whole shoreline. | Added a curved near beach, wave wash, wind-flexed palms and a channel fleet with photographers, seated passengers and spotters. Boats can be turned off. |
| Looking around on screen could fight the camera. Turning to watch a section could shift the player's weight in VR. | Added persistent free look, temporary glances, pressure curves, optional stick-only steering and an assisted drop. |

## How to interpret the water

The added wavelengths run from 2.15 to 10.6 metres. Their angular frequencies follow the finite-depth gravity-wave relation ω² = gk tanh(kh), using a representative reef depth for each break. The same coefficients reach CPU sampling and GPU displacement. Smaller roughness lives in surface normals. Offshore presets delay overturning and favor a pitching lip. Onshore presets favor earlier spilling. The expanding exit plume uses a timed impulse and drag. The large wave still uses authored sections and assist-dependent peel speed. These are real-time approximations, with no live weather, measured local bathymetry or coupled air and water solver.

References consulted include [NOAA Ocean Service on wind-driven waves](https://oceanservice.noaa.gov/facts/wavesinocean.html) and [Finch, Effective Water Simulation from Physical Models, GPU Gems](https://developer.nvidia.com/gpugems/gpugems/part-i-natural-effects/chapter-1-effective-water-simulation-physical-models).

## Before a public demonstration

1. Test on the exact headset and browser to be shown. Verify sitting height, both controller hands, optical hand tracking, recenter, grip and trigger response. Check that the panel pauses the wave and that both columns select correctly.
2. Run at the target refresh rate for at least 15 minutes. Check frame timing inside the tube and during impact spray. The 72 Hz target allows about 13.9 ms per frame. Compare Sharp and Smoother before committing to a setting.
3. Inspect both eyes for clipping when looking down at the deck and turning all the way around. Check both stances, particularly with shorter and taller players. The body uses an inferred pose for untracked joints.
4. Confirm HTTPS hosting, pre-load both islands and every sky, and test returning from a wipeout. Start guests seated with Assisted, Guided, Stick only, comfort vignette and Softer wipeouts.
