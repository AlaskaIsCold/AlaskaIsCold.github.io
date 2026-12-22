# TRAPPIST-1 model provenance

**Primary data**

- Agol, E. et al. (2021), "Refining the Transit-timing and Photometric Analysis of TRAPPIST-1: Masses, Radii, Densities, Dynamics, and Ephemerides", The Planetary Science Journal 2, 1. DOI: 10.3847/PSJ/abd022. Table 2: fitted orbital periods, t0, e cos ω, e sin ω. https://ntrs.nasa.gov/api/citations/20210000129/downloads/Agol_2021_Planet._Sci._J._2_1_Refining.Trappist1.pdf
- NASA Exoplanet Archive, TRAPPIST-1 overview, Agol et al. 2021 solution column: semimajor axes, radii, masses, and inclinations. https://exoplanetarchive.ipac.caltech.edu/overview/TRAPPIST-1

The NASA archive aggregates published analyses; its values should not be interpreted as an exact measurement of absolutely known present-day positions.

## Implementation

The fitted eccentricity vector is converted to eccentricity e = hypot(e cos ω, e sin ω) and argument of pericenter ω = atan2(e sin ω, e cos ω). For each planet, the approximate true anomaly at inferior conjunction is π/2 − ω (near-edge-on geometry). True anomaly is converted to mean anomaly at t0. For each simulation date, the mean anomaly advances linearly with the reported period. Kepler's equation M = E − e sin E is solved by Newton iteration. The orbit ellipse is then evaluated with the star at its focus. The observed inclination is applied relative to a common, almost edge-on reference plane (all ascending nodes are assumed equal). The user rotates the rendering camera, not the orbits.

The program initializes from the current system clock converted to UTC Julian date, not an exact BJD_TDB time conversion. This is a visual approximation of phase; the fitted t0 convention is treated as inferior conjunction. Planet–planet gravitational interactions and their effect on transit timing, resonant libration, apsidal precession, stellar reflex motion, relativistic effects, measurement uncertainties, and time-scale/light-travel corrections are not modeled. Phase predictions extrapolated years beyond the observations are uncertain. The system is not a precision ephemeris and should not be used for transit scheduling.

Orbital distances are proportional. Relative radii determine the sizes of deliberately enlarged planet markers, not a common physical scale with orbital distances. The star is stylized. Planet colors are aesthetic copper, not measured colors.

This implementation uses an independent, documented 2021 solution instead of combining heterogeneous orbital solutions. A future version could use a validated N-body model with consistent osculating initial conditions.
