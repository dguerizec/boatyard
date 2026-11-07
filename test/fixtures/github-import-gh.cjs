const args = process.argv.slice(2);
if (args[0] === 'api') {
  const endpoint = args.at(-1);
  let value;
  if (endpoint === 'user') value = { id: 7, login: 'example' };
  else if (endpoint === 'repos/team/project') value = { full_name: 'team/project', owner: { id: 8 }, default_branch: 'main', private: true, visibility: 'private', fork: false };
  else if (endpoint.includes('/contributors')) value = [{ id: 7, type: 'User' }];
  else if (endpoint.includes('/commits')) value = [{ sha: 'root', parents: [], author: { id: 7 } }];
  else process.exit(1);
  if (args.includes('--include')) process.stdout.write('HTTP/2.0 200 OK\r\n\r\n');
  process.stdout.write(JSON.stringify(value));
} else if (args[0] === 'repo' && args[1] === 'clone') {
  const { spawnSync } = require('node:child_process');
  const result = spawnSync('git', ['clone', process.env.BOATYARD_IMPORT_FIXTURE, args[3]], { stdio: 'inherit' });
  if (result.status === 0) {
    const remote = spawnSync('git', ['-C', args[3], 'remote', 'set-url', 'origin', `https://github.com/${args[2]}.git`], { stdio: 'inherit' });
    process.exit(remote.status ?? 1);
  }
  process.exit(result.status ?? 1);
} else process.exit(1);
