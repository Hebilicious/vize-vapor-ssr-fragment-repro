# vize: Vapor SSR markup for a multi-root component does not hydrate on Vue 3.6.0-rc.17

`App.vue` is a `<script setup vapor>` component with two root nodes.

```sh
npm install && npm run repro
```

## Versions

- vize 0.826.0
- vue 3.6.0-rc.17

## Expected

vize compiles the server render as Vue does. Vue's Vapor runtime hydrates the HTML with no mismatch.

## Actual

```
vize server HTML: <!--[--><p>first</p><p>second</p><!--]-->
Vue  server HTML: <!--[$--><p>first</p><p>second</p><!--]-->
Hydrating vize's HTML: [Vue warn]: Hydration node mismatch:
- rendered on server: [object Comment] (start of fragment)
- expected on client: <p>
Hydrating Vue's HTML : no mismatch
```

The command exits with code 1.

## Cause

Since Vue 3.6.0-rc.15, `@vue/compiler-ssr` writes a Vapor range around the root of a Vapor component that has
more than one root node (`ssrCodegenTransform`). In 3.6.0-rc.17 it is `<!--[$-->` … `<!--]-->` (in rc.15 and rc.16
it was `<!--{-->` … `<!--}-->`). Vue's Vapor runtime claims that range when it hydrates the component. vize writes
the virtual-DOM fragment `<!--[-->` … `<!--]-->`, so the runtime does not find the range.

Up to Vue 3.6.0-rc.14, Vue wrote no Vapor range, and vize's output matched.

## Fix

- Issue: https://github.com/ubugeeei-prod/vize/issues/14249
- Pull request: https://github.com/ubugeeei-prod/vize/pull/14250

With `vize` built from the pull request's branch, the command prints `<!--[$--><p>first</p><p>second</p><!--]-->`
for vize too, both hydrations report no mismatch, and it exits with code 0.
