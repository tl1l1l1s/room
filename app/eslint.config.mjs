import parser from '@babel/eslint-parser';
import hooks from 'eslint-plugin-react-hooks';

export default ['ts','tsx','js'].map(ext => ({
  linterOptions: {noInlineConfig: true},
  files: ['src/**/*.' + ext],
  languageOptions: {
    parser,
    parserOptions: {
      requireConfigFile: false,
      babelOptions: {
        configFile: false,
        babelrc: false,
        parserOpts: {plugins: ext === 'tsx' ? ['typescript', 'jsx'] : ['typescript']}
      }
    }
  },
  plugins: {'react-hooks': hooks},
  rules: {
    'react-hooks/rules-of-hooks': 'error',
    'react-hooks/exhaustive-deps': 'error',
    'no-debugger': 'error',
    'no-duplicate-imports': ['error', {allowSeparateTypeImports:true}],
    'no-unreachable': 'error'
  }
}));
