import nextEslintPluginNext from '@next/eslint-plugin-next';
import nx from '@nx/eslint-plugin';
import baseConfig from '../../eslint.config.mjs';

const prismaBoundaryMessage =
  'AD-2: UI and Server Actions must not import the Prisma client directly. Go through a domain service in src/modules/<domain>.';

export default [
  { plugins: { '@next/next': nextEslintPluginNext } },
  ...nx.configs['flat/react-typescript'],
  ...baseConfig,
  {
    // AD-2 layered boundary: the Prisma client is only reachable from
    // domain services (src/modules) and its own module (src/lib/db).
    files: ['src/**/*.ts', 'src/**/*.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: '@prisma/client', message: prismaBoundaryMessage },
            { name: '@/lib/db', message: prismaBoundaryMessage },
          ],
          patterns: [
            { group: ['@/lib/db/*'], message: prismaBoundaryMessage },
          ],
        },
      ],
    },
  },
  {
    // Domain services and the db module itself are allowed to import Prisma.
    files: ['src/modules/**/*.ts', 'src/lib/db/**/*.ts'],
    rules: {
      'no-restricted-imports': 'off',
    },
  },
  {
    ignores: ['.next/**/*', '**/out-tsc'],
  },
];
