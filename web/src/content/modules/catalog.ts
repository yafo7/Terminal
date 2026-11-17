import type { PackageDefinition } from '../../game/types.ts';

// null = no invented game footprint. Account for registered virtual files only.
export const PACKAGES: PackageDefinition[] = [
  { id: 'ok-desktop', name: 'GUI', category: 'user', dependencies: [], installedSizeBytes: null,
    description: '图形会话与文件浏览器。安装后使用 startx 启动。', app: 'files', files: [
      { path: '/usr/bin/startx', content: '# Terminal OK graphical-session entry\n' },
      { path: '/etc/ok-desktop/session.conf', content: 'session=ok-desktop\n', config: true },
      { path: '/usr/share/applications/ok-files.desktop', content: '[Desktop Entry]\nName=Files\nExec=ok-files\nType=Application\n' },
    ] },
  { id: 'ok-net', name: '网卡驱动', category: 'driver', dependencies: [], installedSizeBytes: null,
    description: '虚拟以太网驱动。安装后 sudo modprobe ok_net。', files: [
      { path: '/usr/lib/modules/6.6.0-ok/kernel/drivers/net/ok_net.ko', content: 'Terminal OK virtual ethernet driver; not a host kernel binary.\n' },
      { path: '/etc/modprobe.d/ok-net.conf', content: '# Load with: modprobe ok_net\n', config: true },
    ] },
  { id: 'ok-browser', name: '浏览器', category: 'user', dependencies: ['ok-desktop'], installedSizeBytes: null,
    description: '浏览本地页面；外部内容尚未接入。', app: 'browser', files: [
      { path: '/usr/bin/ok-browser', content: '# Terminal OK browser application entry\n' },
      { path: '/etc/ok-browser/browser.conf', content: 'homepage=http://localhost/\n', config: true },
      { path: '/usr/share/applications/ok-browser.desktop', content: '[Desktop Entry]\nName=Browser\nExec=ok-browser\nType=Application\n' },
    ] },
  { id: 'ok-comms', name: '通讯工具', category: 'user', dependencies: ['ok-desktop'], installedSizeBytes: null,
    description: '本地邮箱与回环发送。没有预写故事消息。', app: 'comms', files: [
      { path: '/usr/bin/ok-comms', content: '# Terminal OK local communications entry\n' },
      { path: '/etc/ok-comms/mail.conf', content: 'account=agent@localhost\ntransport=loopback\n', config: true },
      { path: '/usr/share/applications/ok-comms.desktop', content: '[Desktop Entry]\nName=Messages\nExec=ok-comms\nType=Application\n' },
    ] },
  { id: 'ok-platformer', name: '小猫', category: 'user', dependencies: ['ok-desktop'], installedSizeBytes: null,
    description: 'A / D 移动，空格跳跃。', app: 'platformer', files: [
      { path: '/usr/bin/ok-platformer', content: '# Terminal OK 2D movement application entry\n' },
      { path: '/usr/share/applications/ok-platformer.desktop', content: '[Desktop Entry]\nName=Movement\nExec=ok-platformer\nType=Application\n' },
    ] },
];
