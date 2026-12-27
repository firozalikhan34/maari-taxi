import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = import.meta.dirname;
const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || path.join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk');
const tools = path.join(sdk, 'build-tools', '35.0.0');
const platform = path.join(sdk, 'platforms', 'android-35', 'android.jar');
const temp = path.join(root, 'app', 'build', 'manual-debug');
const output = path.join(root, 'app', 'build', 'outputs', 'apk', 'debug');
const source = path.join(root, 'app', 'src', 'main');
const apk = path.join(output, 'app-debug.apk');

function run(command, args) {
  const result = spawnSync(command, args, { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${path.basename(command)} exited with ${result.status}`);
}

if (!fs.existsSync(platform)) throw new Error(`Android SDK Platform 35 missing: ${platform}`);
for (const name of ['aapt2.exe', 'zipalign.exe', 'lib/d8.jar', 'lib/apksigner.jar']) {
  if (!fs.existsSync(path.join(tools, name))) throw new Error(`Android Build Tools 35 missing: ${name}`);
}

fs.rmSync(temp, { recursive: true, force: true });
fs.mkdirSync(path.join(temp, 'classes'), { recursive: true });
fs.mkdirSync(path.join(temp, 'dex'), { recursive: true });
fs.mkdirSync(output, { recursive: true });
const localPlatform = path.join(temp, 'android.jar');
fs.copyFileSync(platform, localPlatform);
const manifest = fs.readFileSync(path.join(source, 'AndroidManifest.xml'), 'utf8').replace('${usesCleartextTraffic}', 'true');
const tempManifest = path.join(temp, 'AndroidManifest.xml');
fs.writeFileSync(tempManifest, manifest);
const javaFile = path.join(source, 'java', 'com', 'maarigadi', 'driver', 'MainActivity.java');
run('javac', ['-source', '17', '-target', '17', '-classpath', localPlatform, '-d', path.join(temp, 'classes'), javaFile, path.join(source, 'java', 'com', 'maarigadi', 'driver', 'DocumentProvider.java')]);
const classDir = path.join(temp, 'classes', 'com', 'maarigadi', 'driver');
const classFiles = fs.readdirSync(classDir).filter(name => name.endsWith('.class')).map(name => path.join(classDir, name));
run('java', ['-cp', path.join(tools, 'lib', 'd8.jar'), 'com.android.tools.r8.D8', '--lib', localPlatform, '--min-api', '26', '--output', path.join(temp, 'dex'), ...classFiles]);
const unsigned = path.join(temp, 'unsigned.apk');
const resources = path.join(temp, 'resources.zip');
run(path.join(tools, 'aapt2.exe'), ['compile', '--dir', path.join(source, 'res'), '-o', resources]);
run(path.join(tools, 'aapt2.exe'), ['link', '--manifest', tempManifest, '-I', localPlatform, '-R', resources, '--auto-add-overlay', '--min-sdk-version', '26', '--target-sdk-version', '35', '--version-code', '1', '--version-name', '1.0.0', '-o', unsigned]);
run('jar', ['uf', unsigned, '-C', source, 'assets', '-C', path.join(temp, 'dex'), 'classes.dex']);
run(path.join(tools, 'zipalign.exe'), ['-f', '4', unsigned, apk]);
const key = path.join(root, 'app', 'build', 'debug.keystore');
if (!fs.existsSync(key)) {
  run('keytool', ['-genkeypair', '-keystore', key, '-storepass', 'android', '-keypass', 'android', '-alias', 'androiddebugkey', '-dname', 'CN=Android Debug,O=Android,C=US', '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000']);
}
run('java', ['-jar', path.join(tools, 'lib', 'apksigner.jar'), 'sign', '--ks', key, '--ks-pass', 'pass:android', '--key-pass', 'pass:android', '--out', path.join(temp, 'signed.apk'), apk]);
fs.copyFileSync(path.join(temp, 'signed.apk'), apk);
run('java', ['-jar', path.join(tools, 'lib', 'apksigner.jar'), 'verify', '--verbose', apk]);
console.log(`Debug APK: ${apk}`);
