# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

delegated（任务书写明技术栈与产品范围由实现者判断）：Vite + React + TypeScript 前端，Express + TypeScript 本地 API，无外部数据库。默认演示运行时，设置中可接 OpenAI 兼容 Chat Completions。

## Users

推断：一人公司或小组里，负责给 Agent 派活、盖章和看花费的那个人。使用情境是自己的桌子、白天、同时有几名 Agent 在跑，需要知道谁在做哪张工单、哪一件必须自己点头。

## Product Purpose

本地可运行的多 Agent 管理平台。把编制、工单、协作运行、轨迹、花费和人工审批放在同一个控制面里。没有模型密钥时界面与主路径仍然完整；有密钥时规划步骤可以走真实补全。

## Positioning

推断：它不是聊天窗，也不是流程图编辑器。一次值守能同时看见「谁在干活」和「哪一张要你盖章」，运行、移交、花费和审批共用同一次运行记录。

## Operating Context

推断：本地 `npm run dev`，浏览器操作。数据默认在内存并写入 gitignore 的 `data/state.json`。演示编制名称为「北窗」，数字是本地生成的，不是生产遥测。

## Capabilities and Constraints

任务书点名、本仓库要做出的能力：Agent 注册与汇报线、工单流转、多 Agent 协作运行、运行状态与日志、轨迹瀑布、成本、人工审批、技能与工具策略。

约束：不启动真实的 Claude Code / Codex 进程；不把演示评分说成生产评分器；不实现检查点时间旅行。工具执行在演示运行时里完成。密钥只留在本地数据文件，接口不回传原文。

未决：多用户登录、多公司隔离、生产级持久化数据库。

## Brand Commitments

仓库名 opc-multi-agent。产品在界面中称为 OPC，演示公司称为北窗。界面文案以中文为主。

## Evidence on Hand

开库时只有一句 README。演示编制、工单、运行和账本都是本仓库编写的合成数据，界面上标明「演示」。不存在可引用的客户、收入或基准测试。

## Product Principles

- 值守优先：打开第一眼要能回答谁在跑、谁在等你。
- 人还在回路里：对外和暂停类动作先问人，分档只帮助判断，不代替盖章。
- 账要能对上：花费、预算和运行记录来自同一份状态。
- 没有密钥也能看完一条协作，有密钥时走同一套规划接口。
- 说清楚什么是演示，什么才会打到模型。
