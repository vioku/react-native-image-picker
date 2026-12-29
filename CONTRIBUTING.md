# Contributing

Contributions are always welcome, no matter how large or small!

We want this community to be friendly and respectful to each other. Please read and follow our [Code of Conduct](./CODE_OF_CONDUCT.md) in all interactions with the project.

## Development Workflow

This repository is a monorepo managed with [Yarn 4 workspaces](https://yarnpkg.com/features/workspaces):

- **Root directory**: `@vioku/react-native-image-picker` (TypeScript public API, Nitro spec, pure Kotlin Android implementation, pure Swift iOS implementation).
- **`example/`**: React Native example app wired to the local library source.

Make sure you have the Node.js version specified in [`.nvmrc`](./.nvmrc) installed, then install dependencies from the root directory:

```sh
yarn
```

> Because this workspace uses Yarn 4, use `yarn` (not `npm`) for local development.

### Nitro Codegen (`nitrogen`)

This library uses [Nitro Modules](https://nitro.margelo.com/) with a single `ImagePicker` HybridObject defined in [`src/native/ImagePicker.nitro.ts`](./src/native/ImagePicker.nitro.ts).

Generated `nitrogen/` files are gitignored and must be generated locally:

- On first clone (before building Android or iOS).
- Whenever you modify `src/native/ImagePicker.nitro.ts` or any shared enum exported from `src/types.ts`.

```sh
yarn nitrogen
```

### Working on Native Code

- **iOS (Swift)**: Run `cd example/ios && bundle exec pod install`, then open `example/ios/ViokuReactNativeImagePickerExample.xcworkspace` in Xcode (`16.4+`). Find library sources under `Pods > Development Pods > ViokuReactNativeImagePicker`.
- **Android (Kotlin)**: Open `example/android` in Android Studio. Find library sources under the `:vioku_react-native-image-picker` module.

JavaScript/TypeScript changes reflect immediately in the example app via Metro. Native Swift/Kotlin/C++ changes require rebuilding the example app.

### Running the Example App

```sh
# Start Metro bundler
yarn example start

# Run on Android
yarn example android

# Run on iOS
yarn example ios
```

### Verification & Testing

Run the full verification suite before opening a pull request:

```sh
# TypeScript checks (library + example app)
yarn typecheck
yarn typecheck:example

# Lint & formatting
yarn lint
yarn lint --fix

# Jest unit tests (with coverage)
yarn test --coverage

# Build JS/types & verify Nitrogen codegen
yarn prepare
```

#### Native Unit Tests

- **Android (JVM unit tests)**:
  ```sh
  cd example/android
  ./gradlew :vioku_react-native-image-picker:testDebugUnitTest --no-daemon
  ```
- **iOS (`XCTest` on Simulator)**:
  ```sh
  xcodebuild test \
    -workspace example/ios/ViokuReactNativeImagePickerExample.xcworkspace \
    -scheme ViokuReactNativeImagePicker \
    -destination "platform=iOS Simulator,name=iPhone 17 Pro"
  ```

## Commit Message Convention

We follow [Conventional Commits](https://www.conventionalcommits.org/en) (enforced automatically via `lefthook` + `commitlint`):

- `feat`: new user-facing feature (e.g. `feat(ios): support HDR video remuxing`)
- `fix`: bug fix (e.g. `fix(android): map resized HEIC output to JPEG`)
- `refactor`: internal refactoring with no behavioral change
- `docs`: documentation updates
- `test`: adding or updating tests
- `chore`: tooling, CI, or dependency maintenance

## Scripts Reference

| Script | Purpose |
| --- | --- |
| `yarn` | Install workspace dependencies |
| `yarn nitrogen` | Regenerate Nitro C++/Swift/Kotlin bindings |
| `yarn typecheck` | Type-check library TypeScript source |
| `yarn typecheck:example` | Type-check `example/` app against local library source |
| `yarn lint` | Run ESLint + Prettier checks across the repo |
| `yarn test` | Run Jest unit test suites |
| `yarn prepare` | Build `lib/` and regenerate `nitrogen/` via `bob build` |
| `yarn example start` | Start Metro for the example app |
| `yarn example android` | Build and run the example app on Android |
| `yarn example ios` | Build and run the example app on iOS |
| `yarn release` | Bump version, build, tag, and publish via `release-it` |

## Sending a Pull Request

- Keep pull requests focused on a single concern.
- For public API changes or new platform options, open an issue first to align on the contract before implementing.
- Update relevant guides in [`docs/`](./docs/README.md) and JSDoc comments when behavior changes.
- Verify that TypeScript, lint, Jest, and applicable native tests pass.
- Complete the [Pull Request Template](./.github/PULL_REQUEST_TEMPLATE.md) when opening your PR.
