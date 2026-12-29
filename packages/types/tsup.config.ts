import { defineConfig } from 'tsup';

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    'api/index': 'src/api/index.ts',
    'entities/index': 'src/entities/index.ts',
    'entities/blocks': 'src/entities/blocks.ts',
    'validation/index': 'src/validation/index.ts',
    'validation/block-schemas': 'src/validation/block-schemas.ts',
    'validation/resume-schemas': 'src/validation/resume-schemas.ts',
    'validation/application-schemas': 'src/validation/application-schemas.ts',
    'entities/resume': 'src/entities/resume.ts',
    'entities/application': 'src/entities/application.ts',
    'validation/workspace-schemas': 'src/validation/workspace-schemas.ts',
    'entities/billing': 'src/entities/billing.ts',
    'enums/index': 'src/enums/index.ts',
  },
  format: ['esm'],
  dts: true,
  clean: false,
  splitting: false,
  sourcemap: true,
  minify: false,
  external: ['zod'],
  outDir: 'dist',
  target: 'es2022',
});
