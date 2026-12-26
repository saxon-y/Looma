# Looma 文档

Looma 是一款 Web 端多人实时协同流程图与评论评审工具，面向产品、研发、测试和运营团队。界面保持朴素，默认收起非必要面板，让画布成为工作重心。

## 从这里开始

- [快速开始](getting-started.md)：注册账号、进入工作台、新建第一张流程图
- [绘制流程图](drawing.md)：图元、连线、对齐和画布操作
- [实时协同](collaboration.md)：在线成员、光标、同步状态和个人撤销
- [评论评审](comments.md)：节点图钉、回复、提及和待处理流转
- [分享与权限](sharing.md)：链接分享、成员邀请和访客查看
- [导出与版本](export-versions.md)：SVG / PNG / JSON，以及快照恢复
- [识图建图](sketch-ai.md)：把草图或截图还原为可编辑流程图
- [自托管部署](self-host.md)：Docker Compose 与环境变量
- [本地开发](development.md)：安装依赖、启动服务和运行测试

## 产品边界

Looma 聚焦标准流程图与轻量架构图。用户写入的节点文字、评论和标题保持原文，不会随界面语言改写。分享链接保持 `/canvas/:id?shareToken=`，方便不同语言的协作者打开同一份文档。
