module.exports = {
  filename: 'Solution.cpp',
  image: 'gcc:12',
  compile: ['g++', '-O2', '-std=c++17', 'Solution.cpp', '-o', 'Solution'],
  command: ['./Solution'],
};
