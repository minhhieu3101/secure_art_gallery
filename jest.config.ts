import type { Config } from 'jest';
import { pathsToModuleNameMapper } from 'ts-jest';
import ts from 'typescript';

const { config: tsconfig } = ts.readConfigFile('./tsconfig.json', ts.sys.readFile);

const paths = tsconfig?.compilerOptions?.paths ?? {};

const config: Config = {
    preset: 'ts-jest/presets/default-esm',

    extensionsToTreatAsEsm: ['.ts'],

    rootDir: '.',

    testRegex: '.*\\.spec\\.ts$',

    moduleFileExtensions: ['js', 'json', 'ts'],

    transform: {
        '^.+\\.tsx?$': [
            'ts-jest',
            {
                useESM: true,
                tsconfig: {
                    ...tsconfig.compilerOptions,
                    module: 'ESNext',
                    moduleResolution: 'Bundler',
                    isolatedModules: true,
                },
            },
        ],
    },

    moduleNameMapper: {
        ...pathsToModuleNameMapper(paths, {
            prefix: '<rootDir>/',
        }),
        '^(\\.{1,2}/.*)\\.js$': '$1',
    },

    collectCoverageFrom: [
        'src/**/*.(t|j)s',
        'libs/**/*.(t|j)s',
        'apps/**/*.(t|j)s',

        '!src/cpp_core/build/**',
        '!**/node_modules/**',
        '!**/dist/**',
    ],

    coverageDirectory: './coverage',

    testEnvironment: 'node',
};

export default config;
