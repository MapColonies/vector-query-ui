# Changelog

## [2.0.0](https://github.com/MapColonies/vector-query-ui/compare/v1.2.1...v2.0.0) (2026-12-27)


### ⚠ BREAKING CHANGES

* `direct` / `APP_DIRECT` is gone. A deployment that set it to false now calls its services from the browser, so they must allow CORS.

### Features

* base map picker in the map settings (MAPCO-13324) ([0332087](https://github.com/MapColonies/vector-query-ui/commit/0332087b452ebed75c594e7d2ff054f5335146fd))
* pick, order and fade catalog base maps from the map settings ([043527d](https://github.com/MapColonies/vector-query-ui/commit/043527d67e74bbcca3d77f6e6e9629242c45e523))
* read feature history from a configurable wfs on demand ([eed102d](https://github.com/MapColonies/vector-query-ui/commit/eed102d62eafcfb92074c8908cf653c62b72c2e7))


### Bug Fixes

* load cesium only when the 3d view is opened ([00780a7](https://github.com/MapColonies/vector-query-ui/commit/00780a7f0ce70707e1f1f27182ee818f7a98f64b))
* pin the helm image to the chart version ([8ea8abe](https://github.com/MapColonies/vector-query-ui/commit/8ea8abe7d9dddb87c322cbae1119b3d457254d98))
* production hardening (MAPCO-13322) ([c9d4a15](https://github.com/MapColonies/vector-query-ui/commit/c9d4a15122a200d3e26e781f4b5645a308a4d614))
* time out hung services, survive render errors and send the key to the catalog ([ecebb9f](https://github.com/MapColonies/vector-query-ui/commit/ecebb9f5edcc8603562f1dd74e21bc3f46ebf318))


### Code Refactoring

* remove direct mode, the browser always calls the services ([019a30e](https://github.com/MapColonies/vector-query-ui/commit/019a30e0d92b11a7e0cbef145f1385cbc730ce2c))


### Build System

* fail the image build when the lockfile is out of sync ([7fcb176](https://github.com/MapColonies/vector-query-ui/commit/7fcb17606f0960e68ae27eb41e5e9acfd794322f))

## [1.2.1](https://github.com/MapColonies/vector-query-ui/compare/v1.2.0...v1.2.1) (2026-10-12)


### Bug Fixes

* extrude the 3d geometry, not the 2d one padded with zero heights ([9fc8636](https://github.com/MapColonies/vector-query-ui/commit/9fc86361a357389c6959c6bf007fe90a72df9f61))

## [1.2.0](https://github.com/MapColonies/vector-query-ui/compare/v1.1.1...v1.2.0) (2026-10-12)


### Features

* show the extrusion values in the 3D view ([341fe81](https://github.com/MapColonies/vector-query-ui/commit/341fe811667d585d72ddbdb132c48d12e86cf514))

## [1.1.1](https://github.com/MapColonies/vector-query-ui/compare/v1.1.0...v1.1.1) (2026-10-12)


### Bug Fixes

* build with a relative base so the app works behind a path prefix ([65d48bf](https://github.com/MapColonies/vector-query-ui/commit/65d48bf2cb5ed18f18ef0ea936a24ebb3d326ecc))

## [1.1.0](https://github.com/MapColonies/vector-query-ui/compare/v1.0.0...v1.1.0) (2026-10-11)


### Features

* configure 3d extrusion between two height fields ([31e0975](https://github.com/MapColonies/vector-query-ui/commit/31e0975010fa28b8a1140ee5e4c6897aacf383e3))


### Bug Fixes

* draw 3d features relative to their ground height ([ad29d7f](https://github.com/MapColonies/vector-query-ui/commit/ad29d7ffb17412fcb8c169d4734d10cd49a9fee5))

## 1.0.0 (2026-10-11)


### Features

* add the repo ([1135bd8](https://github.com/MapColonies/vector-query-ui/commit/1135bd8aab9a3586e80b7d7996da5bdc4a6bd65a))


### Bug Fixes

* reject empty geometry from geojson input ([e12fd13](https://github.com/MapColonies/vector-query-ui/commit/e12fd134ad761a94cd45e9af9fde2fc4f567c4cf))


### Helm Changes

* move chart to helm root ([1cebc57](https://github.com/MapColonies/vector-query-ui/commit/1cebc573d33392333c8c8e5603198ec98bbb9328))


### Build System

* add eslint, prettier, commitlint and husky tooling ([93317ee](https://github.com/MapColonies/vector-query-ui/commit/93317ee8f0f0869c7a665e181767ea9a284ea835))
* copy husky before npm ci in docker image ([0ead9e3](https://github.com/MapColonies/vector-query-ui/commit/0ead9e3c0f6c422f380657d34a2fe40a670a13c7))
* regenerate lockfile so npm ci works on npm 10 ([3977c9f](https://github.com/MapColonies/vector-query-ui/commit/3977c9f9311b2869e2e605b8f3097060da9e16fe))
