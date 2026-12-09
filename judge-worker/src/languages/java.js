module.exports = {
  filename: 'Main.java',
  image: 'eclipse-temurin:21-jdk',
  compile: ['javac', '-proc:none', 'Main.java'],
  command: ['java', '-cp', '/work', 'Main'],
};
