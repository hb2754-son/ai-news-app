## 프론트매터:
- name : convention-check
- description : 커밋 전 변경된 코드를 검토한다. 코딩 컨벤션 준수 여부와 코드 품질을 점검한다. 
- disable-model-invocation:true
- allowed-tools:Bash(git*)

## 스킬내용
1. 현재 브랜치에서 변경된 코드를 가져온 후
2. conventions.md의 규칙을 기준으로 변경된 코드의 각 항목을 '통과' 또는 '개선필요'로 표시해줘.
3. '개선필요' 항목이 있으면 어떻게 수정해야 하는지 코드 예시와 함께 알려줘.
4. 모든항목이 '통과' 라면 '커밋 준비가 완료 되었습니다!'를 출력해 

## 참조파일
- 검토 기준:[conventions.md](conventions.md)
