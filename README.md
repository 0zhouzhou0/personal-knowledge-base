# 个人知识库

PDF 和 HTML 混合发布，按文件夹自动分类，不需要维护分类表。

```text
pdf/
  数学/
    泰勒展开原理详解.html
  自动控制/
    动态响应.pdf
  resources/       # 公共资源，不生成卡片
  其他笔记.pdf      # 根目录文档显示为“未分类”
```

作者自行选择上传位置；一级子文件夹为分类，深层文件夹显示为路径。标题取自文件名，支持标题及路径搜索、PDF/HTML 标识。以 . 或 _ 开头的文件或目录不发布。HTML 附件使用相对路径；移动文档时须同时移动附件或修正引用。

```sh
make
python3 -m http.server 8000 --directory public
```

访问 http://localhost:8000/ 。推送 main 后 GitHub Pages 自动发布。
日常构建只需要 Python 3、Git、Make；不编译 Typst，不使用 npm。
旧 Typst 源文件在 notes/、template/、assets/，保留，不发布。
旧网页仍有 CDN 依赖；迁移方法见 AGENTS.md。
