"""The 3D studio: builds, checks and renders cinematic scenes in Blender from a scene spec.

What a film asks for is a "scene" (stage): a place, things, people, light and camera, given as data.

  finding     shelf (searches and fetches models online), models (brings them in), assets (Poly Haven
              textures, skies and props), library/ (vetted models, the cast of people)
  building    stage, sets, places, city, land, plants, aircraft, machines, maps, props, people, data
  making      core (helpers over the Blender 5 interfaces), geo (modelling), nodes (Geometry Nodes),
              materials, light, camera, comp (the finishing effects)
  running     build (from description to scene), check, render, load (keeps a buffer on the computer)
"""
